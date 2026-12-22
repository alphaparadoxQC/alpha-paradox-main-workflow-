import React, { createContext, useContext, useState } from 'react';

const ResearchArtifactContext = createContext({
  rawInspection: null,
  preparedArtifact: null,
  activeRun: null,
  setRawInspection: () => {},
  setPreparedArtifact: () => {},
  setActiveRun: () => {},
  clearArtifact: () => {}
});

export function ResearchArtifactProvider({ children }) {
  const [rawInspection, setRawInspection] = useState(null);
  const [preparedArtifact, setPreparedArtifact] = useState(null);
  const [activeRun, setActiveRun] = useState(null);

  const clearArtifact = () => {
    setRawInspection(null);
    setPreparedArtifact(null);
    setActiveRun(null);
  };

  return (
    <ResearchArtifactContext.Provider
      value={{
        rawInspection,
        preparedArtifact,
        activeRun,
        setRawInspection,
        setPreparedArtifact,
        setActiveRun,
        clearArtifact
      }}
    >
      {children}
    </ResearchArtifactContext.Provider>
  );
}

export function useResearchArtifact() {
  return useContext(ResearchArtifactContext);
}
