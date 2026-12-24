"""
Local System Terminal Router (strictly loopback-only).

Executes real shell commands directly on the local developer machine for the
Quantum Notebook Terminal drawer and keeps persistent per-session cwd so
`cd`, `ls`, `pwd`, `python`, `pip`, `git`, `node`, `npm`, etc. behave like
a real macOS/Linux terminal using the workspace `backend/.venv` Python first.

Security invariant:
  Rejects any request whose client host is not a loopback address
  (127.0.0.1, ::1, localhost, or FastAPI TestClient's "testclient") with 403.
"""

from __future__ import annotations

import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/terminal", tags=["Local System Terminal"])

_BACKEND_DIR = Path(__file__).resolve().parent
_COMPOSER_DIR = _BACKEND_DIR.parent
_VENV_BIN = _BACKEND_DIR / ".venv" / "bin"
_SENTINEL = "__ALPHA_TERM_CWD__:"
_LOOPBACK_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}

# Per-session persistent working directories
_SESSION_CWD: dict[str, str] = {}


def _require_loopback(request: Request) -> None:
    host = (request.client.host if request.client else "").strip().lower()
    if host not in _LOOPBACK_HOSTS:
        raise HTTPException(
            status_code=403,
            detail="System terminal execution is restricted to localhost loopback connections.",
        )


def _get_shell() -> str:
    shell = os.environ.get("SHELL", "/bin/zsh")
    return shell if os.path.exists(shell) else "/bin/sh"


def _get_session_cwd(session_id: str, requested_cwd: Optional[str] = None) -> str:
    if requested_cwd and os.path.isdir(requested_cwd):
        _SESSION_CWD[session_id] = os.path.abspath(requested_cwd)
        return _SESSION_CWD[session_id]
    cwd = _SESSION_CWD.get(session_id)
    if cwd and os.path.isdir(cwd):
        return cwd
    default_cwd = str(_COMPOSER_DIR if _COMPOSER_DIR.is_dir() else _BACKEND_DIR)
    _SESSION_CWD[session_id] = default_cwd
    return default_cwd


def _build_env() -> dict[str, str]:
    env = dict(os.environ)
    path_parts = []
    if _VENV_BIN.is_dir():
        path_parts.append(str(_VENV_BIN))
        env["VIRTUAL_ENV"] = str(_BACKEND_DIR / ".venv")
    if env.get("PATH"):
        path_parts.append(env["PATH"])
    env["PATH"] = os.pathsep.join(path_parts)
    env["TERM"] = "dumb"
    env["PYTHONUNBUFFERED"] = "1"
    return env


class TerminalExecuteRequest(BaseModel):
    session_id: str = Field(default="session-default")
    command: str = Field(..., min_length=1)
    cwd: Optional[str] = Field(default=None)
    timeout_sec: int = Field(default=30, ge=1, le=120)


@router.get("/info")
def terminal_info(request: Request, session_id: str = "session-default"):
    _require_loopback(request)
    return {
        "cwd": _get_session_cwd(session_id),
        "shell": _get_shell(),
        "python_executable": sys.executable,
        "python_version": sys.version.split()[0],
        "venv_active": _VENV_BIN.is_dir(),
    }


@router.post("/execute")
def terminal_execute(request: Request, req: TerminalExecuteRequest):
    _require_loopback(request)
    t0 = time.perf_counter()
    cwd = _get_session_cwd(req.session_id, req.cwd)
    shell = _get_shell()
    env = _build_env()

    # Run user command and always capture final exit code and updated $PWD.
    wrapped = (
        f"{req.command}\n"
        "__alpha_rc=$?\n"
        f"printf '\\n{_SENTINEL}%s\\n' \"$PWD\"\n"
        "exit $__alpha_rc\n"
    )

    try:
        proc = subprocess.run(
            [shell, "-c", wrapped],
            cwd=cwd,
            env=env,
            capture_output=True,
            text=True,
            timeout=req.timeout_sec,
        )
        stdout = proc.stdout or ""
        stderr = proc.stderr or ""
        exit_code = int(proc.returncode)
    except subprocess.TimeoutExpired as exc:
        stdout = exc.stdout.decode("utf-8", errors="replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")
        stderr = f"Command timed out after {req.timeout_sec}s."
        exit_code = 124
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Terminal execution failed: {exc}") from exc

    new_cwd = cwd
    if _SENTINEL in stdout:
        before, _, after = stdout.rpartition(f"\n{_SENTINEL}")
        if not before and stdout.startswith(_SENTINEL):
            _, _, after = stdout.partition(_SENTINEL)
            stdout = ""
        else:
            stdout = before
        candidate_cwd = after.splitlines()[0].strip() if after else ""
        if candidate_cwd and os.path.isdir(candidate_cwd):
            new_cwd = os.path.abspath(candidate_cwd)
            _SESSION_CWD[req.session_id] = new_cwd

    return {
        "stdout": stdout.rstrip("\n"),
        "stderr": stderr.rstrip("\n"),
        "exit_code": exit_code,
        "cwd": new_cwd,
        "shell": shell,
        "python_version": sys.version.split()[0],
        "runtime_ms": round((time.perf_counter() - t0) * 1000.0, 1),
    }
