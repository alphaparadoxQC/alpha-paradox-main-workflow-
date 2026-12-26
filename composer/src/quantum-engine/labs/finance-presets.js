// Auto-generated from backend/finance_presets.json (offline Netlify fallback)
export const FINANCE_PRESETS = {
  "generated_by": "backend/finance_track_b.py",
  "attributions": [
    "qiskit-community/qiskit-finance (Apache-2.0) \u2014 tutorials 00..11",
    "portfolio_optimization_101 (Apache-2.0) \u2014 classical convex & backtest baselines",
    "dwave-portfolio-optimization (Apache-2.0) \u2014 multi-period rebalancing & static CSV slices",
    "open-qaoa-ref (GPL-3.0) \u2014 mathematical concepts only (clean-room reimplementation)",
    "PennyLane QML Benchmarks HDF5 (Apache-2.0) \u2014 optional benchmark slices"
  ],
  "universes": {
    "dwave_static": {
      "id": "dwave_static",
      "name": "D-Wave Static Historical CSV (2020\u20132025 Monthly, Apache-2.0)",
      "provenance_data": "PUBLIC STATIC CSV (dwave-portfolio-optimization, Apache-2.0)",
      "rf": 0.04,
      "assets": [
        {
          "id": "COMP_A",
          "name": "COMP_A",
          "mu": 0.2194,
          "vol": 0.2827,
          "sector": "Tech",
          "esg": 78,
          "lot": 1
        },
        {
          "id": "COMP_B",
          "name": "COMP_B",
          "mu": 0.2054,
          "vol": 0.2246,
          "sector": "Semis",
          "esg": 74,
          "lot": 2
        },
        {
          "id": "SRCH_C",
          "name": "SRCH_C",
          "mu": 0.2105,
          "vol": 0.2706,
          "sector": "Media",
          "esg": 71,
          "lot": 1
        },
        {
          "id": "ECOM_D",
          "name": "ECOM_D",
          "mu": 0.1491,
          "vol": 0.3176,
          "sector": "Cloud",
          "esg": 64,
          "lot": 1
        },
        {
          "id": "RETL_E",
          "name": "RETL_E",
          "mu": 0.1906,
          "vol": 0.203,
          "sector": "Retail",
          "esg": 69,
          "lot": 1
        },
        {
          "id": "AUTO_F",
          "name": "AUTO_F",
          "mu": 0.5983,
          "vol": 0.7205,
          "sector": "Auto",
          "esg": 61,
          "lot": 2
        }
      ],
      "corr": [
        [
          1.0,
          0.5879,
          0.4224,
          0.6367,
          0.3815,
          0.6558
        ],
        [
          0.5879,
          1.0,
          0.6091,
          0.6445,
          0.3479,
          0.4922
        ],
        [
          0.4224,
          0.6091,
          1.0,
          0.6449,
          0.2376,
          0.4268
        ],
        [
          0.6367,
          0.6445,
          0.6449,
          1.0,
          0.2997,
          0.6451
        ],
        [
          0.3815,
          0.3479,
          0.2376,
          0.2997,
          1.0,
          0.3156
        ],
        [
          0.6558,
          0.4922,
          0.4268,
          0.6451,
          0.3156,
          1.0
        ]
      ],
      "monthly_prices": {
        "dates": [
          "2020-05-31",
          "2020-06-30",
          "2020-07-31",
          "2020-08-31",
          "2020-09-30",
          "2020-10-31",
          "2020-11-30",
          "2020-12-31",
          "2021-01-31",
          "2021-02-28",
          "2021-03-31",
          "2021-04-30",
          "2021-05-31",
          "2021-06-30",
          "2021-07-31",
          "2021-08-31",
          "2021-09-30",
          "2021-10-31",
          "2021-11-30",
          "2021-12-31",
          "2022-01-31",
          "2022-02-28",
          "2022-03-31",
          "2022-04-30",
          "2022-05-31",
          "2022-06-30",
          "2022-07-31",
          "2022-08-31",
          "2022-09-30",
          "2022-10-31",
          "2022-11-30",
          "2022-12-31",
          "2023-01-31",
          "2023-02-28",
          "2023-03-31",
          "2023-04-30",
          "2023-05-31",
          "2023-06-30",
          "2023-07-31",
          "2023-08-31",
          "2023-09-30",
          "2023-10-31",
          "2023-11-30",
          "2023-12-31",
          "2024-01-31",
          "2024-02-29",
          "2024-03-31",
          "2024-04-30",
          "2024-05-31",
          "2024-06-30",
          "2024-07-31",
          "2024-08-31",
          "2024-09-30",
          "2024-10-31",
          "2024-11-30",
          "2024-12-31",
          "2025-01-31",
          "2025-02-28",
          "2025-03-31",
          "2025-04-30",
          "2025-05-31"
        ],
        "tickers": [
          "COMP_A",
          "COMP_B",
          "SRCH_C",
          "ECOM_D",
          "RETL_E",
          "AUTO_F"
        ],
        "rows": [
          [
            79.48,
            183.25,
            71.45,
            122.12,
            41.35,
            55.67
          ],
          [
            91.2,
            203.51,
            70.68,
            137.94,
            39.93,
            71.99
          ],
          [
            106.26,
            205.01,
            74.15,
            158.23,
            43.13,
            95.38
          ],
          [
            129.04,
            225.53,
            81.71,
            172.55,
            46.28,
            166.11
          ],
          [
            115.81,
            210.33,
            73.48,
            157.44,
            46.64,
            143.0
          ],
          [
            108.86,
            202.47,
            81.05,
            151.81,
            46.25,
            129.35
          ],
          [
            119.05,
            214.07,
            88.04,
            158.4,
            50.93,
            189.2
          ],
          [
            132.69,
            222.42,
            87.59,
            162.85,
            48.05,
            235.22
          ],
          [
            131.96,
            231.96,
            91.79,
            160.31,
            46.83,
            264.51
          ],
          [
            121.26,
            232.38,
            101.84,
            154.65,
            43.31,
            225.17
          ],
          [
            122.15,
            235.77,
            103.43,
            154.7,
            45.28,
            222.64
          ],
          [
            131.46,
            252.18,
            120.51,
            173.37,
            46.64,
            236.48
          ],
          [
            124.61,
            249.68,
            120.58,
            161.15,
            47.34,
            208.41
          ],
          [
            136.96,
            270.9,
            125.32,
            172.01,
            47.01,
            226.57
          ],
          [
            145.86,
            284.91,
            135.22,
            166.38,
            47.52,
            229.07
          ],
          [
            151.83,
            301.88,
            145.46,
            173.54,
            49.37,
            245.24
          ],
          [
            141.5,
            281.92,
            133.27,
            164.25,
            46.46,
            258.49
          ],
          [
            149.8,
            331.62,
            148.27,
            168.62,
            49.81,
            371.33
          ],
          [
            165.3,
            330.59,
            142.45,
            175.35,
            46.88,
            381.59
          ],
          [
            177.57,
            336.32,
            144.68,
            166.72,
            48.23,
            352.26
          ],
          [
            174.78,
            310.98,
            135.7,
            149.57,
            46.6,
            312.24
          ],
          [
            165.12,
            298.79,
            134.89,
            153.56,
            45.05,
            290.14
          ],
          [
            174.61,
            308.31,
            139.65,
            163.0,
            49.64,
            359.2
          ],
          [
            157.65,
            277.52,
            114.97,
            124.28,
            51.0,
            290.25
          ],
          [
            148.84,
            271.87,
            114.04,
            120.21,
            42.88,
            252.75
          ],
          [
            136.72,
            256.83,
            109.37,
            106.21,
            40.53,
            224.47
          ],
          [
            162.51,
            280.74,
            116.64,
            134.95,
            44.02,
            297.15
          ],
          [
            157.22,
            261.47,
            109.15,
            126.77,
            44.18,
            275.61
          ],
          [
            138.2,
            232.9,
            96.15,
            113.0,
            43.23,
            265.25
          ],
          [
            153.34,
            232.13,
            94.66,
            102.44,
            47.44,
            227.54
          ],
          [
            148.03,
            255.14,
            101.45,
            96.54,
            50.81,
            194.7
          ],
          [
            129.93,
            239.82,
            88.73,
            84.0,
            47.26,
            123.18
          ],
          [
            144.29,
            247.81,
            99.87,
            103.13,
            47.96,
            173.22
          ],
          [
            147.41,
            249.42,
            90.3,
            94.23,
            47.38,
            205.71
          ],
          [
            164.9,
            288.3,
            104.0,
            103.29,
            49.15,
            207.46
          ],
          [
            169.68,
            307.26,
            108.22,
            105.45,
            50.32,
            164.31
          ],
          [
            177.25,
            328.39,
            123.37,
            120.58,
            48.96,
            203.93
          ],
          [
            193.97,
            340.54,
            120.97,
            130.36,
            52.39,
            261.77
          ],
          [
            196.45,
            335.92,
            133.11,
            133.68,
            53.29,
            267.43
          ],
          [
            187.87,
            327.76,
            137.35,
            138.01,
            54.2,
            258.08
          ],
          [
            171.21,
            315.75,
            131.85,
            127.12,
            53.31,
            250.22
          ],
          [
            170.77,
            338.11,
            125.3,
            133.09,
            54.47,
            200.84
          ],
          [
            189.95,
            378.91,
            133.92,
            146.09,
            51.9,
            240.08
          ],
          [
            192.53,
            376.04,
            140.93,
            151.94,
            52.55,
            248.48
          ],
          [
            184.4,
            397.58,
            141.8,
            155.2,
            55.08,
            187.29
          ],
          [
            180.75,
            413.64,
            139.78,
            176.76,
            58.61,
            201.88
          ],
          [
            171.48,
            420.72,
            152.26,
            180.38,
            60.17,
            175.79
          ],
          [
            170.33,
            389.33,
            164.64,
            175.0,
            59.35,
            183.28
          ],
          [
            192.25,
            415.13,
            173.96,
            176.44,
            65.76,
            178.08
          ],
          [
            210.62,
            446.95,
            183.42,
            193.25,
            67.71,
            197.88
          ],
          [
            222.08,
            418.35,
            173.15,
            186.98,
            68.64,
            232.07
          ],
          [
            229.0,
            417.14,
            165.11,
            178.5,
            77.23,
            214.11
          ],
          [
            233.0,
            430.3,
            167.19,
            186.33,
            80.75,
            261.63
          ],
          [
            225.91,
            406.35,
            172.69,
            186.4,
            81.95,
            249.85
          ],
          [
            237.33,
            423.46,
            170.49,
            207.89,
            92.5,
            345.16
          ],
          [
            250.42,
            421.5,
            190.44,
            219.39,
            90.35,
            403.84
          ],
          [
            236.0,
            415.06,
            205.6,
            237.68,
            98.16,
            404.6
          ],
          [
            241.84,
            396.99,
            172.22,
            212.28,
            98.61,
            292.98
          ],
          [
            222.13,
            375.39,
            156.23,
            190.26,
            87.79,
            259.16
          ],
          [
            212.5,
            395.26,
            160.89,
            184.42,
            97.25,
            282.16
          ],
          [
            195.27,
            450.18,
            169.59,
            200.99,
            96.34,
            339.34
          ]
        ]
      }
    },
    "sp500": {
      "id": "sp500",
      "name": "S&P 500 Tech Mega-Caps (Stylized Benchmark)",
      "provenance_data": "BENCHMARK SYNTHETIC (calibrated stylized moments)",
      "rf": 0.04,
      "assets": [
        {
          "id": "AAPL",
          "name": "Apple Inc.",
          "mu": 0.145,
          "vol": 0.22,
          "sector": "Tech",
          "esg": 78,
          "lot": 1
        },
        {
          "id": "MSFT",
          "name": "Microsoft Corp.",
          "mu": 0.138,
          "vol": 0.2,
          "sector": "Cloud",
          "esg": 84,
          "lot": 1
        },
        {
          "id": "GOOGL",
          "name": "Alphabet Inc.",
          "mu": 0.122,
          "vol": 0.21,
          "sector": "Media",
          "esg": 71,
          "lot": 1
        },
        {
          "id": "NVDA",
          "name": "Nvidia Corp.",
          "mu": 0.26,
          "vol": 0.38,
          "sector": "Semis",
          "esg": 74,
          "lot": 2
        },
        {
          "id": "AMZN",
          "name": "Amazon.com Inc.",
          "mu": 0.15,
          "vol": 0.25,
          "sector": "Cloud",
          "esg": 62,
          "lot": 1
        },
        {
          "id": "TSLA",
          "name": "Tesla Inc.",
          "mu": 0.21,
          "vol": 0.44,
          "sector": "Auto",
          "esg": 59,
          "lot": 2
        }
      ],
      "corr": [
        [
          1.0,
          0.72,
          0.68,
          0.65,
          0.6,
          0.48
        ],
        [
          0.72,
          1.0,
          0.75,
          0.68,
          0.64,
          0.45
        ],
        [
          0.68,
          0.75,
          1.0,
          0.62,
          0.65,
          0.42
        ],
        [
          0.65,
          0.68,
          0.62,
          1.0,
          0.58,
          0.52
        ],
        [
          0.6,
          0.64,
          0.65,
          0.58,
          1.0,
          0.44
        ],
        [
          0.48,
          0.45,
          0.42,
          0.52,
          0.44,
          1.0
        ]
      ]
    },
    "nifty50": {
      "id": "nifty50",
      "name": "NIFTY 50 Bluechips (Stylized Benchmark)",
      "provenance_data": "BENCHMARK SYNTHETIC (calibrated stylized moments)",
      "rf": 0.065,
      "assets": [
        {
          "id": "RELIANCE",
          "name": "Reliance Industries",
          "mu": 0.165,
          "vol": 0.24,
          "sector": "Energy",
          "esg": 58,
          "lot": 1
        },
        {
          "id": "TCS",
          "name": "Tata Consultancy",
          "mu": 0.132,
          "vol": 0.18,
          "sector": "IT",
          "esg": 82,
          "lot": 1
        },
        {
          "id": "INFY",
          "name": "Infosys Ltd.",
          "mu": 0.14,
          "vol": 0.21,
          "sector": "IT",
          "esg": 86,
          "lot": 1
        },
        {
          "id": "HDFCBANK",
          "name": "HDFC Bank",
          "mu": 0.155,
          "vol": 0.19,
          "sector": "Banking",
          "esg": 73,
          "lot": 2
        },
        {
          "id": "ICICIBANK",
          "name": "ICICI Bank",
          "mu": 0.178,
          "vol": 0.23,
          "sector": "Banking",
          "esg": 70,
          "lot": 2
        },
        {
          "id": "LT",
          "name": "Larsen & Toubro",
          "mu": 0.162,
          "vol": 0.22,
          "sector": "Infra",
          "esg": 65,
          "lot": 1
        }
      ],
      "corr": [
        [
          1.0,
          0.42,
          0.45,
          0.52,
          0.55,
          0.58
        ],
        [
          0.42,
          1.0,
          0.78,
          0.38,
          0.36,
          0.32
        ],
        [
          0.45,
          0.78,
          1.0,
          0.4,
          0.39,
          0.35
        ],
        [
          0.52,
          0.38,
          0.4,
          1.0,
          0.72,
          0.48
        ],
        [
          0.55,
          0.36,
          0.39,
          0.72,
          1.0,
          0.51
        ],
        [
          0.58,
          0.32,
          0.35,
          0.48,
          0.51,
          1.0
        ]
      ]
    },
    "global": {
      "id": "global",
      "name": "Global Multi-Asset (portfolio_optimization_101 style)",
      "provenance_data": "BENCHMARK SYNTHETIC (factor-structured Student-t returns)",
      "rf": 0.035,
      "assets": [
        {
          "id": "US_EQ",
          "name": "US Equities",
          "mu": 0.112,
          "vol": 0.16,
          "sector": "Equity",
          "esg": 68,
          "lot": 1
        },
        {
          "id": "INTL_EQ",
          "name": "Developed Intl Eq",
          "mu": 0.094,
          "vol": 0.17,
          "sector": "Equity",
          "esg": 75,
          "lot": 1
        },
        {
          "id": "EM_EQ",
          "name": "Emerging Markets",
          "mu": 0.118,
          "vol": 0.23,
          "sector": "Equity",
          "esg": 54,
          "lot": 1
        },
        {
          "id": "BONDS",
          "name": "Investment Grade Bonds",
          "mu": 0.048,
          "vol": 0.08,
          "sector": "FixedIncome",
          "esg": 79,
          "lot": 2
        },
        {
          "id": "GOLD",
          "name": "Gold Bullion",
          "mu": 0.072,
          "vol": 0.14,
          "sector": "Commodity",
          "esg": 58,
          "lot": 1
        },
        {
          "id": "REIT",
          "name": "Global REITs",
          "mu": 0.088,
          "vol": 0.19,
          "sector": "RealEstate",
          "esg": 72,
          "lot": 1
        }
      ],
      "corr": [
        [
          1.0,
          0.8,
          0.68,
          -0.22,
          0.08,
          0.62
        ],
        [
          0.8,
          1.0,
          0.74,
          -0.18,
          0.12,
          0.58
        ],
        [
          0.68,
          0.74,
          1.0,
          -0.12,
          0.18,
          0.5
        ],
        [
          -0.22,
          -0.18,
          -0.12,
          1.0,
          0.25,
          0.05
        ],
        [
          0.08,
          0.12,
          0.18,
          0.25,
          1.0,
          0.1
        ],
        [
          0.62,
          0.58,
          0.5,
          0.05,
          0.1,
          1.0
        ]
      ]
    },
    "qiskit_4q": {
      "id": "qiskit_4q",
      "name": "Qiskit Finance 01_portfolio_optimization (4-Asset Seed=123)",
      "provenance_data": "BENCHMARK SYNTHETIC (qiskit-finance RandomDataProvider spec)",
      "rf": 0.03,
      "assets": [
        {
          "id": "TICKER0",
          "name": "Asset 0 (Qiskit)",
          "mu": 0.0153,
          "vol": 0.21,
          "sector": "A",
          "esg": 72,
          "lot": 1
        },
        {
          "id": "TICKER1",
          "name": "Asset 1 (Qiskit)",
          "mu": -0.0079,
          "vol": 0.19,
          "sector": "B",
          "esg": 65,
          "lot": 1
        },
        {
          "id": "TICKER2",
          "name": "Asset 2 (Qiskit)",
          "mu": 0.0005,
          "vol": 0.23,
          "sector": "A",
          "esg": 81,
          "lot": 1
        },
        {
          "id": "TICKER3",
          "name": "Asset 3 (Qiskit)",
          "mu": 0.0291,
          "vol": 0.24,
          "sector": "C",
          "esg": 76,
          "lot": 1
        }
      ],
      "corr": [
        [
          1.0,
          0.24,
          -0.12,
          0.35
        ],
        [
          0.24,
          1.0,
          0.41,
          -0.08
        ],
        [
          -0.12,
          0.41,
          1.0,
          0.18
        ],
        [
          0.35,
          -0.08,
          0.18,
          1.0
        ]
      ]
    },
    "multi_asset": {
      "id": "multi_asset",
      "name": "Multi-Asset Diversified (India + Global)",
      "provenance_data": "BENCHMARK SYNTHETIC (cross-asset India + Global stylized moments)",
      "rf": 0.065,
      "assets": [
        {
          "id": "NIFTYBEES",
          "name": "Indian Large-Cap Equity",
          "mu": 0.128,
          "vol": 0.165,
          "sector": "Equity",
          "asset_class": "Equity",
          "esg": 74,
          "lot": 1
        },
        {
          "id": "GSEC10Y",
          "name": "India 10Y G-Sec Bond",
          "mu": 0.071,
          "vol": 0.068,
          "sector": "Fixed Income",
          "asset_class": "Fixed Income",
          "esg": 82,
          "lot": 2
        },
        {
          "id": "GOLDBEES",
          "name": "Gold ETF (Crisis Hedge)",
          "mu": 0.088,
          "vol": 0.135,
          "sector": "Commodity",
          "asset_class": "Commodity",
          "esg": 62,
          "lot": 1
        },
        {
          "id": "USDINR",
          "name": "USD/INR Currency Exposure",
          "mu": 0.032,
          "vol": 0.058,
          "sector": "FX",
          "asset_class": "FX",
          "esg": 70,
          "lot": 1
        },
        {
          "id": "LIQUIDBEES",
          "name": "Cash / T-Bill Money Market",
          "mu": 0.064,
          "vol": 0.008,
          "sector": "Cash",
          "asset_class": "Cash",
          "esg": 88,
          "lot": 2
        },
        {
          "id": "SP500ETF",
          "name": "US / Global Equity ETF",
          "mu": 0.118,
          "vol": 0.168,
          "sector": "Global Equity",
          "asset_class": "Global Equity",
          "esg": 72,
          "lot": 1
        }
      ],
      "corr": [
        [
          1.0,
          -0.18,
          -0.05,
          -0.3,
          0.0,
          0.54
        ],
        [
          -0.18,
          1.0,
          0.16,
          0.08,
          0.08,
          -0.14
        ],
        [
          -0.05,
          0.16,
          1.0,
          0.32,
          0.02,
          0.06
        ],
        [
          -0.3,
          0.08,
          0.32,
          1.0,
          0.04,
          -0.12
        ],
        [
          0.0,
          0.08,
          0.02,
          0.04,
          1.0,
          0.0
        ],
        [
          0.54,
          -0.14,
          0.06,
          -0.12,
          0.0,
          1.0
        ]
      ]
    }
  },
  "stress_scenarios": {
    "2008_gfc": {
      "id": "2008_gfc",
      "name": "2008 Global Financial Crisis (Stylized Shock)",
      "provenance": "BENCHMARK SYNTHETIC",
      "mu_shift_ann": -0.34,
      "vol_mult": 2.45,
      "df": 3.5,
      "shock_events": [
        -0.048,
        -0.072,
        -0.09,
        -0.055,
        -0.064,
        -0.041
      ]
    },
    "2020_covid": {
      "id": "2020_covid",
      "name": "2020 COVID-19 Liquidity Crash (Stylized Shock)",
      "provenance": "BENCHMARK SYNTHETIC",
      "mu_shift_ann": -0.26,
      "vol_mult": 2.85,
      "df": 3.2,
      "shock_events": [
        -0.052,
        -0.095,
        -0.12,
        0.094,
        -0.045,
        0.062
      ]
    },
    "2022_rates": {
      "id": "2022_rates",
      "name": "2022 Inflation & Rate-Hike Regime (Stylized Shock)",
      "provenance": "BENCHMARK SYNTHETIC",
      "mu_shift_ann": -0.18,
      "vol_mult": 1.65,
      "df": 5.0,
      "shock_events": [
        -0.032,
        -0.041,
        -0.038,
        -0.025,
        -0.036,
        -0.019
      ]
    }
  },
  "qgan_reference_params": [
    0.29399714,
    0.38853322,
    0.9557694,
    0.07245791,
    6.02626428,
    0.13537225
  ],
  "borrowers_sample": [
    {
      "dti": 0.3105,
      "utilization": 0.0307,
      "late_payments": 0.0,
      "ltv": 0.6715,
      "tenure_years": 1.62,
      "default": 0
    },
    {
      "dti": 0.1498,
      "utilization": 0.4269,
      "late_payments": 0.0,
      "ltv": 0.9673,
      "tenure_years": 7.24,
      "default": 0
    },
    {
      "dti": 0.2686,
      "utilization": 0.0884,
      "late_payments": 0.0,
      "ltv": 0.5911,
      "tenure_years": 4.55,
      "default": 0
    },
    {
      "dti": 0.5662,
      "utilization": 0.663,
      "late_payments": 0.0,
      "ltv": 0.8755,
      "tenure_years": 0.5,
      "default": 1
    },
    {
      "dti": 0.3927,
      "utilization": 0.3795,
      "late_payments": 1.0,
      "ltv": 0.5452,
      "tenure_years": 5.84,
      "default": 0
    },
    {
      "dti": 0.4836,
      "utilization": 0.713,
      "late_payments": 3.0,
      "ltv": 0.8986,
      "tenure_years": 0.5,
      "default": 1
    },
    {
      "dti": 0.1986,
      "utilization": 0.2872,
      "late_payments": 1.0,
      "ltv": 0.6081,
      "tenure_years": 8.82,
      "default": 0
    },
    {
      "dti": 0.6215,
      "utilization": 0.8513,
      "late_payments": 1.0,
      "ltv": 0.86,
      "tenure_years": 1.82,
      "default": 1
    },
    {
      "dti": 0.2866,
      "utilization": 0.1529,
      "late_payments": 0.0,
      "ltv": 0.7968,
      "tenure_years": 0.5,
      "default": 0
    },
    {
      "dti": 0.7194,
      "utilization": 0.7039,
      "late_payments": 1.0,
      "ltv": 0.9791,
      "tenure_years": 5.0,
      "default": 1
    },
    {
      "dti": 0.6446,
      "utilization": 0.529,
      "late_payments": 3.0,
      "ltv": 0.8952,
      "tenure_years": 2.67,
      "default": 1
    },
    {
      "dti": 0.5747,
      "utilization": 0.7782,
      "late_payments": 3.0,
      "ltv": 0.8916,
      "tenure_years": 4.01,
      "default": 1
    },
    {
      "dti": 0.2394,
      "utilization": 0.2842,
      "late_payments": 0.0,
      "ltv": 0.8647,
      "tenure_years": 11.38,
      "default": 0
    },
    {
      "dti": 0.3741,
      "utilization": 0.3938,
      "late_payments": 0.0,
      "ltv": 0.6518,
      "tenure_years": 3.39,
      "default": 0
    },
    {
      "dti": 0.3651,
      "utilization": 0.5931,
      "late_payments": 1.0,
      "ltv": 1.05,
      "tenure_years": 0.87,
      "default": 1
    },
    {
      "dti": 0.1841,
      "utilization": 0.3254,
      "late_payments": 1.0,
      "ltv": 0.5019,
      "tenure_years": 1.58,
      "default": 0
    },
    {
      "dti": 0.2783,
      "utilization": 0.4373,
      "late_payments": 0.0,
      "ltv": 0.6026,
      "tenure_years": 6.21,
      "default": 0
    },
    {
      "dti": 0.2928,
      "utilization": 0.2442,
      "late_payments": 0.0,
      "ltv": 0.884,
      "tenure_years": 6.65,
      "default": 0
    },
    {
      "dti": 0.3543,
      "utilization": 0.2395,
      "late_payments": 0.0,
      "ltv": 0.6054,
      "tenure_years": 5.97,
      "default": 0
    },
    {
      "dti": 0.0849,
      "utilization": 0.4138,
      "late_payments": 0.0,
      "ltv": 0.6697,
      "tenure_years": 5.18,
      "default": 0
    },
    {
      "dti": 0.5679,
      "utilization": 0.8328,
      "late_payments": 6.0,
      "ltv": 0.9072,
      "tenure_years": 6.26,
      "default": 1
    },
    {
      "dti": 0.275,
      "utilization": 0.2505,
      "late_payments": 0.0,
      "ltv": 0.526,
      "tenure_years": 11.34,
      "default": 0
    },
    {
      "dti": 0.3416,
      "utilization": 0.03,
      "late_payments": 0.0,
      "ltv": 0.7411,
      "tenure_years": 5.67,
      "default": 0
    },
    {
      "dti": 0.4361,
      "utilization": 0.9883,
      "late_payments": 3.0,
      "ltv": 0.8863,
      "tenure_years": 3.96,
      "default": 1
    },
    {
      "dti": 0.2448,
      "utilization": 0.3779,
      "late_payments": 0.0,
      "ltv": 0.4974,
      "tenure_years": 5.56,
      "default": 0
    },
    {
      "dti": 0.507,
      "utilization": 0.7419,
      "late_payments": 1.0,
      "ltv": 0.7488,
      "tenure_years": 3.39,
      "default": 1
    },
    {
      "dti": 0.1941,
      "utilization": 0.4105,
      "late_payments": 0.0,
      "ltv": 0.3609,
      "tenure_years": 7.33,
      "default": 0
    },
    {
      "dti": 0.3165,
      "utilization": 0.302,
      "late_payments": 0.0,
      "ltv": 1.0177,
      "tenure_years": 8.13,
      "default": 0
    },
    {
      "dti": 0.1947,
      "utilization": 0.2694,
      "late_payments": 1.0,
      "ltv": 0.4498,
      "tenure_years": 5.79,
      "default": 0
    },
    {
      "dti": 0.4942,
      "utilization": 0.4065,
      "late_payments": 0.0,
      "ltv": 0.6844,
      "tenure_years": 7.73,
      "default": 0
    },
    {
      "dti": 0.3332,
      "utilization": 0.2249,
      "late_payments": 0.0,
      "ltv": 0.8788,
      "tenure_years": 10.14,
      "default": 0
    },
    {
      "dti": 0.3169,
      "utilization": 0.2316,
      "late_payments": 0.0,
      "ltv": 0.6189,
      "tenure_years": 5.46,
      "default": 0
    },
    {
      "dti": 0.2372,
      "utilization": 0.1087,
      "late_payments": 1.0,
      "ltv": 0.4726,
      "tenure_years": 3.55,
      "default": 0
    },
    {
      "dti": 0.4633,
      "utilization": 0.6047,
      "late_payments": 3.0,
      "ltv": 0.7837,
      "tenure_years": 1.52,
      "default": 1
    },
    {
      "dti": 0.3578,
      "utilization": 0.1187,
      "late_payments": 0.0,
      "ltv": 0.681,
      "tenure_years": 10.62,
      "default": 0
    },
    {
      "dti": 0.2288,
      "utilization": 0.2323,
      "late_payments": 1.0,
      "ltv": 0.5117,
      "tenure_years": 7.73,
      "default": 0
    },
    {
      "dti": 0.5016,
      "utilization": 0.4397,
      "late_payments": 1.0,
      "ltv": 1.0173,
      "tenure_years": 2.86,
      "default": 1
    },
    {
      "dti": 0.3343,
      "utilization": 0.5079,
      "late_payments": 0.0,
      "ltv": 0.6702,
      "tenure_years": 9.78,
      "default": 0
    },
    {
      "dti": 0.196,
      "utilization": 0.1404,
      "late_payments": 1.0,
      "ltv": 0.6226,
      "tenure_years": 9.27,
      "default": 0
    },
    {
      "dti": 0.3231,
      "utilization": 0.3714,
      "late_payments": 0.0,
      "ltv": 0.5921,
      "tenure_years": 9.8,
      "default": 0
    },
    {
      "dti": 0.554,
      "utilization": 0.5319,
      "late_payments": 3.0,
      "ltv": 0.9613,
      "tenure_years": 4.19,
      "default": 1
    },
    {
      "dti": 0.176,
      "utilization": 0.2464,
      "late_payments": 0.0,
      "ltv": 0.663,
      "tenure_years": 9.1,
      "default": 0
    },
    {
      "dti": 0.2119,
      "utilization": 0.1941,
      "late_payments": 0.0,
      "ltv": 0.4115,
      "tenure_years": 8.92,
      "default": 0
    },
    {
      "dti": 0.355,
      "utilization": 0.326,
      "late_payments": 0.0,
      "ltv": 0.499,
      "tenure_years": 7.77,
      "default": 0
    },
    {
      "dti": 0.5668,
      "utilization": 0.639,
      "late_payments": 1.0,
      "ltv": 0.8653,
      "tenure_years": 0.57,
      "default": 1
    },
    {
      "dti": 0.3451,
      "utilization": 0.1551,
      "late_payments": 1.0,
      "ltv": 0.609,
      "tenure_years": 8.69,
      "default": 0
    },
    {
      "dti": 0.3929,
      "utilization": 0.0685,
      "late_payments": 0.0,
      "ltv": 0.6965,
      "tenure_years": 6.69,
      "default": 0
    },
    {
      "dti": 0.2645,
      "utilization": 0.2389,
      "late_payments": 0.0,
      "ltv": 0.9168,
      "tenure_years": 6.33,
      "default": 0
    },
    {
      "dti": 0.5481,
      "utilization": 0.3891,
      "late_payments": 2.0,
      "ltv": 0.7878,
      "tenure_years": 5.67,
      "default": 1
    },
    {
      "dti": 0.3679,
      "utilization": 0.0959,
      "late_payments": 0.0,
      "ltv": 0.5632,
      "tenure_years": 6.93,
      "default": 0
    },
    {
      "dti": 0.4023,
      "utilization": 0.2419,
      "late_payments": 0.0,
      "ltv": 0.4493,
      "tenure_years": 5.58,
      "default": 0
    },
    {
      "dti": 0.3678,
      "utilization": 0.4001,
      "late_payments": 0.0,
      "ltv": 0.5712,
      "tenure_years": 7.42,
      "default": 0
    },
    {
      "dti": 0.6562,
      "utilization": 0.6569,
      "late_payments": 1.0,
      "ltv": 0.908,
      "tenure_years": 0.5,
      "default": 1
    },
    {
      "dti": 0.2615,
      "utilization": 0.3731,
      "late_payments": 0.0,
      "ltv": 0.6277,
      "tenure_years": 2.21,
      "default": 0
    },
    {
      "dti": 0.2484,
      "utilization": 0.226,
      "late_payments": 0.0,
      "ltv": 0.5291,
      "tenure_years": 5.68,
      "default": 0
    },
    {
      "dti": 0.4601,
      "utilization": 0.6359,
      "late_payments": 2.0,
      "ltv": 0.8045,
      "tenure_years": 4.23,
      "default": 1
    },
    {
      "dti": 0.3268,
      "utilization": 0.3228,
      "late_payments": 1.0,
      "ltv": 0.555,
      "tenure_years": 6.99,
      "default": 0
    },
    {
      "dti": 0.3213,
      "utilization": 0.3769,
      "late_payments": 0.0,
      "ltv": 0.4877,
      "tenure_years": 11.35,
      "default": 0
    },
    {
      "dti": 0.6158,
      "utilization": 0.7428,
      "late_payments": 1.0,
      "ltv": 0.8503,
      "tenure_years": 1.47,
      "default": 1
    },
    {
      "dti": 0.1976,
      "utilization": 0.364,
      "late_payments": 0.0,
      "ltv": 0.4613,
      "tenure_years": 3.2,
      "default": 0
    }
  ],
  "verified_benchmarks": {
    "portfolio_sp500": {
      "module": "portfolio_management_diversification",
      "dataset_name": "S&P 500 Tech Mega-Caps (Stylized Benchmark)",
      "data_provenance": "BENCHMARK SYNTHETIC (calibrated stylized moments)",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "cvxpy_available": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
      "solver_label": "QAOA (p=2, warm_start, COBYLA)",
      "qaoa": {
        "reps": 2,
        "init_strategy": "warm_start",
        "optimizer": "COBYLA",
        "optimizer_note": "",
        "convergence_trace": [
          7.49453,
          1.55522,
          1.02391,
          0.97548,
          0.96377,
          0.95704,
          0.9547,
          0.95013,
          0.94388,
          0.94205,
          0.93671,
          0.92387,
          0.91986,
          0.91673
        ]
      },
      "multi_period": {
        "source": "dwave-portfolio-optimization/src/multi_period.py (Apache-2.0 concept)",
        "periods": 4,
        "total_tx_cost": 0.721,
        "final_wealth_qaoa": 72.17,
        "final_wealth_eq": 94.6,
        "schedule": [
          {
            "period": "P1",
            "selected": [
              "MSFT",
              "NVDA",
              "TSLA"
            ],
            "turnover_pct": 0.0,
            "tx_cost_paid": 0.0,
            "wealth_qaoa": 78.54,
            "wealth_eq": 86.26
          },
          {
            "period": "P2",
            "selected": [
              "MSFT",
              "GOOGL",
              "AMZN"
            ],
            "turnover_pct": 133.3,
            "tx_cost_paid": 0.524,
            "wealth_qaoa": 79.83,
            "wealth_eq": 96.01
          },
          {
            "period": "P3",
            "selected": [
              "MSFT",
              "GOOGL",
              "AMZN"
            ],
            "turnover_pct": 0.0,
            "tx_cost_paid": 0.0,
            "wealth_qaoa": 59.16,
            "wealth_eq": 67.29
          },
          {
            "period": "P4",
            "selected": [
              "AAPL",
              "MSFT",
              "GOOGL"
            ],
            "turnover_pct": 66.7,
            "tx_cost_paid": 0.197,
            "wealth_qaoa": 72.17,
            "wealth_eq": 94.6
          }
        ]
      },
      "assets": [
        {
          "id": "AAPL",
          "mu": 0.145,
          "vol": 0.22,
          "sector": "Tech",
          "esg": 78.0,
          "lot": 1.0
        },
        {
          "id": "MSFT",
          "mu": 0.138,
          "vol": 0.2,
          "sector": "Cloud",
          "esg": 84.0,
          "lot": 1.0
        },
        {
          "id": "GOOGL",
          "mu": 0.122,
          "vol": 0.21,
          "sector": "Media",
          "esg": 71.0,
          "lot": 1.0
        },
        {
          "id": "NVDA",
          "mu": 0.26,
          "vol": 0.38,
          "sector": "Semis",
          "esg": 74.0,
          "lot": 2.0
        },
        {
          "id": "AMZN",
          "mu": 0.15,
          "vol": 0.25,
          "sector": "Cloud",
          "esg": 62.0,
          "lot": 1.0
        },
        {
          "id": "TSLA",
          "mu": 0.21,
          "vol": 0.44,
          "sector": "Auto",
          "esg": 59.0,
          "lot": 2.0
        }
      ],
      "constraints": {
        "budget": 3,
        "risk_factor": 0.5,
        "penalty_alpha": 2.0,
        "sector_cap": 2,
        "esg_min": 60.0,
        "tx_cost": 0.005,
        "w_max": 0.6,
        "shrinkage": 0.25,
        "ledoit_wolf_delta": 0.0154
      },
      "cov_matrix": [
        [
          0.0484,
          0.03168,
          0.03142,
          0.05434,
          0.033,
          0.04646
        ],
        [
          0.03168,
          0.04,
          0.0315,
          0.05168,
          0.032,
          0.0396
        ],
        [
          0.03142,
          0.0315,
          0.0441,
          0.04948,
          0.03413,
          0.03881
        ],
        [
          0.05434,
          0.05168,
          0.04948,
          0.1444,
          0.0551,
          0.08694
        ],
        [
          0.033,
          0.032,
          0.03413,
          0.0551,
          0.0625,
          0.0484
        ],
        [
          0.04646,
          0.0396,
          0.03881,
          0.08694,
          0.0484,
          0.1936
        ]
      ],
      "corr_matrix": [
        [
          1.0,
          0.72,
          0.68,
          0.65,
          0.6,
          0.48
        ],
        [
          0.72,
          1.0,
          0.75,
          0.68,
          0.64,
          0.45
        ],
        [
          0.68,
          0.75,
          1.0,
          0.62,
          0.65,
          0.42
        ],
        [
          0.65,
          0.68,
          0.62,
          1.0,
          0.58,
          0.52
        ],
        [
          0.6,
          0.64,
          0.65,
          0.58,
          1.0,
          0.44
        ],
        [
          0.48,
          0.45,
          0.42,
          0.52,
          0.44,
          1.0
        ]
      ],
      "qubo_ising": {
        "Q": [
          [
            -10.1258,
            8.03168,
            8.03142,
            8.05434,
            8.033,
            8.04646
          ],
          [
            0.0,
            -10.123,
            8.0315,
            8.05168,
            8.032,
            8.0396
          ],
          [
            0.0,
            0.0,
            -10.10495,
            8.04948,
            8.03412,
            8.03881
          ],
          [
            0.0,
            0.0,
            0.0,
            -10.1828,
            8.0551,
            8.08694
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0,
            -10.11375,
            8.0484
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0,
            0.0,
            -10.1082
          ]
        ],
        "h": [
          -4.98632,
          -4.98511,
          -4.99386,
          -4.98299,
          -4.99378,
          -5.01095
        ],
        "J": [
          [
            0.0,
            2.00792,
            2.00785,
            2.01358,
            2.00825,
            2.01162
          ],
          [
            0.0,
            0.0,
            2.00787,
            2.01292,
            2.008,
            2.0099
          ],
          [
            0.0,
            0.0,
            0.0,
            2.01237,
            2.00853,
            2.0097
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0,
            2.01377,
            2.02174
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0,
            0.0,
            2.0121
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0,
            0.0,
            0.0
          ]
        ],
        "offset": 17.80188,
        "gammas": [
          2.1113,
          1.1398
        ],
        "betas": [
          1.4317,
          1.5007
        ]
      },
      "quantum_solution": {
        "idx": 19,
        "bitstring": "110010",
        "selected": [
          "AAPL",
          "MSFT",
          "AMZN"
        ],
        "x": [
          1.0,
          1.0,
          0.0,
          0.0,
          1.0,
          0.0
        ],
        "objective_full": -0.25087,
        "qubo_base_obj": -0.26087,
        "expected_return": 0.1443,
        "volatility": 0.1956,
        "sharpe": 0.533,
        "feasible": true,
        "cardinality_diff": 0,
        "sector_violations": 0,
        "avg_esg": 74.7,
        "turnover_units": 2,
        "probability": 0.3747
      },
      "exact_reference": {
        "idx": 11,
        "bitstring": "110100",
        "selected": [
          "AAPL",
          "MSFT",
          "NVDA"
        ],
        "x": [
          1.0,
          1.0,
          0.0,
          1.0,
          0.0,
          0.0
        ],
        "objective_full": -0.2789,
        "qubo_base_obj": -0.2889,
        "expected_return": 0.2008,
        "volatility": 0.2685,
        "sharpe": 0.599,
        "feasible": true,
        "cardinality_diff": 0,
        "sector_violations": 0,
        "avg_esg": 78.7,
        "turnover_units": 2,
        "provenance": "CLASSICAL"
      },
      "feasible_probability": 0.7871,
      "feasible_states_count": 20,
      "optimality_gap": 0.02803,
      "top_candidates": [
        {
          "idx": 19,
          "bitstring": "110010",
          "selected": [
            "AAPL",
            "MSFT",
            "AMZN"
          ],
          "x": [
            1.0,
            1.0,
            0.0,
            0.0,
            1.0,
            0.0
          ],
          "objective_full": -0.25087,
          "qubo_base_obj": -0.26087,
          "expected_return": 0.1443,
          "volatility": 0.1956,
          "sharpe": 0.533,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 74.7,
          "turnover_units": 2,
          "probability": 0.3747
        },
        {
          "idx": 7,
          "bitstring": "111000",
          "selected": [
            "AAPL",
            "MSFT",
            "GOOGL"
          ],
          "x": [
            1.0,
            1.0,
            1.0,
            0.0,
            0.0,
            0.0
          ],
          "objective_full": -0.24415400000000004,
          "qubo_base_obj": -0.24415400000000004,
          "expected_return": 0.135,
          "volatility": 0.1891,
          "sharpe": 0.502,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 77.7,
          "turnover_units": 0,
          "probability": 0.1414
        },
        {
          "idx": 11,
          "bitstring": "110100",
          "selected": [
            "AAPL",
            "MSFT",
            "NVDA"
          ],
          "x": [
            1.0,
            1.0,
            0.0,
            1.0,
            0.0,
            0.0
          ],
          "objective_full": -0.2789,
          "qubo_base_obj": -0.2889,
          "expected_return": 0.2008,
          "volatility": 0.2685,
          "sharpe": 0.599,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 78.7,
          "turnover_units": 2,
          "probability": 0.0866
        },
        {
          "idx": 3,
          "bitstring": "110000",
          "selected": [
            "AAPL",
            "MSFT"
          ],
          "x": [
            1.0,
            1.0,
            0.0,
            0.0,
            0.0,
            0.0
          ],
          "objective_full": 1.79788,
          "qubo_base_obj": 1.79288,
          "expected_return": 0.1415,
          "volatility": 0.1948,
          "sharpe": 0.521,
          "feasible": false,
          "cardinality_diff": -1,
          "sector_violations": 0,
          "avg_esg": 81.0,
          "turnover_units": 1,
          "probability": 0.0846
        },
        {
          "idx": 35,
          "bitstring": "110001",
          "selected": [
            "AAPL",
            "MSFT",
            "TSLA"
          ],
          "x": [
            1.0,
            1.0,
            0.0,
            0.0,
            0.0,
            1.0
          ],
          "objective_full": -0.224256,
          "qubo_base_obj": -0.23425600000000002,
          "expected_return": 0.1758,
          "volatility": 0.2818,
          "sharpe": 0.482,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 73.7,
          "turnover_units": 2,
          "probability": 0.0621
        },
        {
          "idx": 2,
          "bitstring": "010000",
          "selected": [
            "MSFT"
          ],
          "x": [
            0.0,
            1.0,
            0.0,
            0.0,
            0.0,
            0.0
          ],
          "objective_full": 7.8919999999999995,
          "qubo_base_obj": 7.882,
          "expected_return": 0.138,
          "volatility": 0.2,
          "sharpe": 0.49,
          "feasible": false,
          "cardinality_diff": -2,
          "sector_violations": 0,
          "avg_esg": 84.0,
          "turnover_units": 2,
          "probability": 0.0376
        },
        {
          "idx": 22,
          "bitstring": "011010",
          "selected": [
            "MSFT",
            "GOOGL",
            "AMZN"
          ],
          "x": [
            0.0,
            1.0,
            1.0,
            0.0,
            1.0,
            0.0
          ],
          "objective_full": -0.22907500000000003,
          "qubo_base_obj": -0.23907500000000004,
          "expected_return": 0.1367,
          "volatility": 0.1949,
          "sharpe": 0.496,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 72.3,
          "turnover_units": 2,
          "probability": 0.0371
        },
        {
          "idx": 26,
          "bitstring": "010110",
          "selected": [
            "MSFT",
            "NVDA",
            "AMZN"
          ],
          "x": [
            0.0,
            1.0,
            0.0,
            1.0,
            1.0,
            0.0
          ],
          "objective_full": -0.26577,
          "qubo_base_obj": -0.28577,
          "expected_return": 0.202,
          "volatility": 0.2706,
          "sharpe": 0.599,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 73.3,
          "turnover_units": 4,
          "probability": 0.0218
        }
      ],
      "classical_baselines": [
        {
          "name": "Equal Weight (1/N)",
          "note": "Zero estimation error benchmark",
          "provenance": "CLASSICAL",
          "expected_return": 0.1708,
          "volatility": 0.2274,
          "sharpe": 0.575,
          "weights": {
            "AAPL": 0.1667,
            "MSFT": 0.1667,
            "GOOGL": 0.1667,
            "NVDA": 0.1667,
            "AMZN": 0.1667,
            "TSLA": 0.1667
          }
        },
        {
          "name": "Min-Variance (QP)",
          "note": "CVXPY-equivalent SLSQP QP",
          "provenance": "CLASSICAL",
          "expected_return": 0.1359,
          "volatility": 0.1877,
          "sharpe": 0.511,
          "weights": {
            "AAPL": 0.2104,
            "MSFT": 0.4295,
            "GOOGL": 0.2808,
            "NVDA": 0.0,
            "AMZN": 0.0794,
            "TSLA": 0.0
          }
        },
        {
          "name": "Max-Sharpe (Tangency)",
          "note": "Homogenized QP; sensitive to \u03bc",
          "provenance": "CLASSICAL",
          "expected_return": 0.1991,
          "volatility": 0.2628,
          "sharpe": 0.606,
          "weights": {
            "AAPL": 0.1659,
            "MSFT": 0.1844,
            "GOOGL": 0.0,
            "NVDA": 0.4346,
            "AMZN": 0.1422,
            "TSLA": 0.0728
          }
        },
        {
          "name": "Max-Sharpe + Ledoit-Wolf",
          "note": "Shrinkage \u03b4=0.02",
          "provenance": "CLASSICAL",
          "expected_return": 0.2139,
          "volatility": 0.2887,
          "sharpe": 0.602,
          "weights": {
            "AAPL": 0.224,
            "MSFT": 0.0,
            "GOOGL": 0.0,
            "NVDA": 0.528,
            "AMZN": 0.133,
            "TSLA": 0.115
          }
        },
        {
          "name": "Risk Parity (ERC)",
          "note": "Equal risk contribution, ignores \u03bc",
          "provenance": "CLASSICAL",
          "expected_return": 0.1602,
          "volatility": 0.2121,
          "sharpe": 0.567,
          "weights": {
            "AAPL": 0.1908,
            "MSFT": 0.205,
            "GOOGL": 0.2008,
            "NVDA": 0.1122,
            "AMZN": 0.1765,
            "TSLA": 0.1148
          }
        },
        {
          "name": "Robust Mean-Variance",
          "note": "Ellipsoidal \u03bc uncertainty (\u03ba=0.45)",
          "provenance": "CLASSICAL",
          "expected_return": 0.2249,
          "volatility": 0.3089,
          "sharpe": 0.599,
          "weights": {
            "AAPL": 0.1004,
            "MSFT": 0.0,
            "GOOGL": 0.0,
            "NVDA": 0.6,
            "AMZN": 0.143,
            "TSLA": 0.1566
          }
        }
      ],
      "efficient_frontier": {
        "sample": [
          {
            "target": 0.122,
            "ret": 0.1359,
            "vol": 0.1877
          },
          {
            "target": 0.1301,
            "ret": 0.1359,
            "vol": 0.1877
          },
          {
            "target": 0.1382,
            "ret": 0.1382,
            "vol": 0.1882
          },
          {
            "target": 0.1464,
            "ret": 0.1464,
            "vol": 0.1941
          },
          {
            "target": 0.1545,
            "ret": 0.1545,
            "vol": 0.2017
          },
          {
            "target": 0.1626,
            "ret": 0.1626,
            "vol": 0.2105
          },
          {
            "target": 0.1707,
            "ret": 0.1707,
            "vol": 0.2205
          },
          {
            "target": 0.1788,
            "ret": 0.1788,
            "vol": 0.2315
          },
          {
            "target": 0.1869,
            "ret": 0.1869,
            "vol": 0.2434
          },
          {
            "target": 0.1951,
            "ret": 0.1951,
            "vol": 0.2561
          },
          {
            "target": 0.2032,
            "ret": 0.2032,
            "vol": 0.2695
          },
          {
            "target": 0.2113,
            "ret": 0.2113,
            "vol": 0.2835
          },
          {
            "target": 0.2194,
            "ret": 0.2194,
            "vol": 0.298
          },
          {
            "target": 0.2275,
            "ret": 0.2275,
            "vol": 0.3151
          },
          {
            "target": 0.2356,
            "ret": 0.2356,
            "vol": 0.3381
          },
          {
            "target": 0.2438,
            "ret": 0.24,
            "vol": 0.3531
          },
          {
            "target": 0.2519,
            "ret": 0.24,
            "vol": 0.3531
          },
          {
            "target": 0.26,
            "ret": 0.24,
            "vol": 0.3531
          }
        ],
        "shrunk": [
          {
            "target": 0.122,
            "ret": 0.1367,
            "vol": 0.172
          },
          {
            "target": 0.1301,
            "ret": 0.1367,
            "vol": 0.172
          },
          {
            "target": 0.1382,
            "ret": 0.1382,
            "vol": 0.1723
          },
          {
            "target": 0.1464,
            "ret": 0.1464,
            "vol": 0.1766
          },
          {
            "target": 0.1545,
            "ret": 0.1545,
            "vol": 0.183
          },
          {
            "target": 0.1626,
            "ret": 0.1626,
            "vol": 0.1911
          },
          {
            "target": 0.1707,
            "ret": 0.1707,
            "vol": 0.2007
          },
          {
            "target": 0.1788,
            "ret": 0.1788,
            "vol": 0.2116
          },
          {
            "target": 0.1869,
            "ret": 0.1869,
            "vol": 0.2237
          },
          {
            "target": 0.1951,
            "ret": 0.1951,
            "vol": 0.2371
          },
          {
            "target": 0.2032,
            "ret": 0.2032,
            "vol": 0.2514
          },
          {
            "target": 0.2113,
            "ret": 0.2113,
            "vol": 0.2666
          },
          {
            "target": 0.2194,
            "ret": 0.2194,
            "vol": 0.2825
          },
          {
            "target": 0.2275,
            "ret": 0.2275,
            "vol": 0.2995
          },
          {
            "target": 0.2356,
            "ret": 0.2356,
            "vol": 0.3225
          },
          {
            "target": 0.2438,
            "ret": 0.24,
            "vol": 0.338
          },
          {
            "target": 0.2519,
            "ret": 0.24,
            "vol": 0.338
          },
          {
            "target": 0.26,
            "ret": 0.24,
            "vol": 0.338
          }
        ]
      },
      "backtest": {
        "summary": {
          "Equal Weight (1/N)": {
            "ann_return": 0.086,
            "ann_vol": 0.2219,
            "sharpe": 0.207,
            "max_drawdown": -0.3728,
            "avg_turnover": 0.0556
          },
          "Min-Variance": {
            "ann_return": 0.0146,
            "ann_vol": 0.1939,
            "sharpe": -0.131,
            "max_drawdown": -0.3197,
            "avg_turnover": 0.2681
          },
          "Max-Sharpe (Sample)": {
            "ann_return": -0.0281,
            "ann_vol": 0.2843,
            "sharpe": -0.239,
            "max_drawdown": -0.4298,
            "avg_turnover": 0.8442
          },
          "Max-Sharpe (Ledoit-Wolf)": {
            "ann_return": -0.0164,
            "ann_vol": 0.2833,
            "sharpe": -0.199,
            "max_drawdown": -0.4294,
            "avg_turnover": 0.7944
          },
          "Risk Parity": {
            "ann_return": 0.065,
            "ann_vol": 0.2106,
            "sharpe": 0.119,
            "max_drawdown": -0.359,
            "avg_turnover": 0.084
          }
        },
        "wealth_curves": {
          "Equal Weight (1/N)": [
            {
              "day": 0,
              "wealth": 1.0029
            },
            {
              "day": 8,
              "wealth": 1.0568
            },
            {
              "day": 16,
              "wealth": 1.0933
            },
            {
              "day": 24,
              "wealth": 1.0038
            },
            {
              "day": 32,
              "wealth": 0.9992
            },
            {
              "day": 40,
              "wealth": 1.0589
            },
            {
              "day": 48,
              "wealth": 1.0415
            },
            {
              "day": 56,
              "wealth": 1.0604
            },
            {
              "day": 64,
              "wealth": 1.0912
            },
            {
              "day": 72,
              "wealth": 1.0185
            },
            {
              "day": 80,
              "wealth": 0.9992
            },
            {
              "day": 88,
              "wealth": 1.0268
            },
            {
              "day": 96,
              "wealth": 0.9851
            },
            {
              "day": 104,
              "wealth": 1.02
            },
            {
              "day": 112,
              "wealth": 1.0828
            },
            {
              "day": 120,
              "wealth": 1.1516
            },
            {
              "day": 128,
              "wealth": 1.0911
            },
            {
              "day": 136,
              "wealth": 1.058
            },
            {
              "day": 144,
              "wealth": 1.0229
            },
            {
              "day": 152,
              "wealth": 0.9824
            },
            {
              "day": 160,
              "wealth": 0.9079
            },
            {
              "day": 168,
              "wealth": 0.8883
            },
            {
              "day": 176,
              "wealth": 0.836
            },
            {
              "day": 184,
              "wealth": 0.8525
            },
            {
              "day": 192,
              "wealth": 0.8183
            },
            {
              "day": 200,
              "wealth": 0.7494
            },
            {
              "day": 208,
              "wealth": 0.7402
            },
            {
              "day": 216,
              "wealth": 0.7609
            },
            {
              "day": 224,
              "wealth": 0.7344
            },
            {
              "day": 232,
              "wealth": 0.7889
            },
            {
              "day": 240,
              "wealth": 0.7893
            },
            {
              "day": 248,
              "wealth": 0.7857
            },
            {
              "day": 256,
              "wealth": 0.8018
            },
            {
              "day": 264,
              "wealth": 0.8448
            },
            {
              "day": 272,
              "wealth": 0.9094
            },
            {
              "day": 280,
              "wealth": 0.8586
            },
            {
              "day": 288,
              "wealth": 0.845
            },
            {
              "day": 296,
              "wealth": 0.9054
            },
            {
              "day": 304,
              "wealth": 0.9166
            },
            {
              "day": 312,
              "wealth": 0.9268
            },
            {
              "day": 320,
              "wealth": 0.9791
            },
            {
              "day": 328,
              "wealth": 0.9978
            },
            {
              "day": 336,
              "wealth": 0.983
            },
            {
              "day": 344,
              "wealth": 0.9942
            },
            {
              "day": 352,
              "wealth": 1.0532
            },
            {
              "day": 360,
              "wealth": 1.0687
            },
            {
              "day": 368,
              "wealth": 1.0526
            },
            {
              "day": 376,
              "wealth": 1.1007
            }
          ],
          "Min-Variance": [
            {
              "day": 0,
              "wealth": 1.0031
            },
            {
              "day": 8,
              "wealth": 1.0622
            },
            {
              "day": 16,
              "wealth": 1.0708
            },
            {
              "day": 24,
              "wealth": 0.9999
            },
            {
              "day": 32,
              "wealth": 0.9826
            },
            {
              "day": 40,
              "wealth": 1.0386
            },
            {
              "day": 48,
              "wealth": 1.0124
            },
            {
              "day": 56,
              "wealth": 0.9984
            },
            {
              "day": 64,
              "wealth": 1.0099
            },
            {
              "day": 72,
              "wealth": 0.9456
            },
            {
              "day": 80,
              "wealth": 0.94
            },
            {
              "day": 88,
              "wealth": 0.9618
            },
            {
              "day": 96,
              "wealth": 0.9334
            },
            {
              "day": 104,
              "wealth": 0.9466
            },
            {
              "day": 112,
              "wealth": 0.9914
            },
            {
              "day": 120,
              "wealth": 1.0608
            },
            {
              "day": 128,
              "wealth": 1.0265
            },
            {
              "day": 136,
              "wealth": 1.0121
            },
            {
              "day": 144,
              "wealth": 0.982
            },
            {
              "day": 152,
              "wealth": 0.9557
            },
            {
              "day": 160,
              "wealth": 0.8861
            },
            {
              "day": 168,
              "wealth": 0.8643
            },
            {
              "day": 176,
              "wealth": 0.8122
            },
            {
              "day": 184,
              "wealth": 0.8198
            },
            {
              "day": 192,
              "wealth": 0.7971
            },
            {
              "day": 200,
              "wealth": 0.7462
            },
            {
              "day": 208,
              "wealth": 0.7351
            },
            {
              "day": 216,
              "wealth": 0.7849
            },
            {
              "day": 224,
              "wealth": 0.7522
            },
            {
              "day": 232,
              "wealth": 0.805
            },
            {
              "day": 240,
              "wealth": 0.808
            },
            {
              "day": 248,
              "wealth": 0.8025
            },
            {
              "day": 256,
              "wealth": 0.8108
            },
            {
              "day": 264,
              "wealth": 0.843
            },
            {
              "day": 272,
              "wealth": 0.9016
            },
            {
              "day": 280,
              "wealth": 0.8543
            },
            {
              "day": 288,
              "wealth": 0.8455
            },
            {
              "day": 296,
              "wealth": 0.8842
            },
            {
              "day": 304,
              "wealth": 0.8724
            },
            {
              "day": 312,
              "wealth": 0.8825
            },
            {
              "day": 320,
              "wealth": 0.9564
            },
            {
              "day": 328,
              "wealth": 0.9805
            },
            {
              "day": 336,
              "wealth": 0.9398
            },
            {
              "day": 344,
              "wealth": 0.9604
            },
            {
              "day": 352,
              "wealth": 0.9964
            },
            {
              "day": 360,
              "wealth": 1.0133
            },
            {
              "day": 368,
              "wealth": 0.9895
            },
            {
              "day": 376,
              "wealth": 0.9993
            }
          ],
          "Max-Sharpe (Sample)": [
            {
              "day": 0,
              "wealth": 1.0031
            },
            {
              "day": 8,
              "wealth": 1.0621
            },
            {
              "day": 16,
              "wealth": 1.0708
            },
            {
              "day": 24,
              "wealth": 0.9879
            },
            {
              "day": 32,
              "wealth": 0.9717
            },
            {
              "day": 40,
              "wealth": 1.0227
            },
            {
              "day": 48,
              "wealth": 1.0614
            },
            {
              "day": 56,
              "wealth": 1.1479
            },
            {
              "day": 64,
              "wealth": 1.1211
            },
            {
              "day": 72,
              "wealth": 1.0413
            },
            {
              "day": 80,
              "wealth": 1.0314
            },
            {
              "day": 88,
              "wealth": 1.0511
            },
            {
              "day": 96,
              "wealth": 0.9618
            },
            {
              "day": 104,
              "wealth": 1.0347
            },
            {
              "day": 112,
              "wealth": 1.1449
            },
            {
              "day": 120,
              "wealth": 1.193
            },
            {
              "day": 128,
              "wealth": 1.1006
            },
            {
              "day": 136,
              "wealth": 1.0323
            },
            {
              "day": 144,
              "wealth": 0.987
            },
            {
              "day": 152,
              "wealth": 0.9335
            },
            {
              "day": 160,
              "wealth": 0.8614
            },
            {
              "day": 168,
              "wealth": 0.8215
            },
            {
              "day": 176,
              "wealth": 0.7719
            },
            {
              "day": 184,
              "wealth": 0.7792
            },
            {
              "day": 192,
              "wealth": 0.7576
            },
            {
              "day": 200,
              "wealth": 0.7092
            },
            {
              "day": 208,
              "wealth": 0.6987
            },
            {
              "day": 216,
              "wealth": 0.7459
            },
            {
              "day": 224,
              "wealth": 0.7149
            },
            {
              "day": 232,
              "wealth": 0.7651
            },
            {
              "day": 240,
              "wealth": 0.7679
            },
            {
              "day": 248,
              "wealth": 0.7627
            },
            {
              "day": 256,
              "wealth": 0.7706
            },
            {
              "day": 264,
              "wealth": 0.8012
            },
            {
              "day": 272,
              "wealth": 0.857
            },
            {
              "day": 280,
              "wealth": 0.812
            },
            {
              "day": 288,
              "wealth": 0.8036
            },
            {
              "day": 296,
              "wealth": 0.8281
            },
            {
              "day": 304,
              "wealth": 0.8254
            },
            {
              "day": 312,
              "wealth": 0.8608
            },
            {
              "day": 320,
              "wealth": 0.9159
            },
            {
              "day": 328,
              "wealth": 0.9109
            },
            {
              "day": 336,
              "wealth": 0.8842
            },
            {
              "day": 344,
              "wealth": 0.8861
            },
            {
              "day": 352,
              "wealth": 0.9168
            },
            {
              "day": 360,
              "wealth": 0.9097
            },
            {
              "day": 368,
              "wealth": 0.8925
            },
            {
              "day": 376,
              "wealth": 0.9014
            }
          ],
          "Max-Sharpe (Ledoit-Wolf)": [
            {
              "day": 0,
              "wealth": 1.0032
            },
            {
              "day": 8,
              "wealth": 1.0616
            },
            {
              "day": 16,
              "wealth": 1.071
            },
            {
              "day": 24,
              "wealth": 0.9877
            },
            {
              "day": 32,
              "wealth": 0.9714
            },
            {
              "day": 40,
              "wealth": 1.0224
            },
            {
              "day": 48,
              "wealth": 1.0612
            },
            {
              "day": 56,
              "wealth": 1.1476
            },
            {
              "day": 64,
              "wealth": 1.1209
            },
            {
              "day": 72,
              "wealth": 1.041
            },
            {
              "day": 80,
              "wealth": 1.0311
            },
            {
              "day": 88,
              "wealth": 1.0508
            },
            {
              "day": 96,
              "wealth": 0.9615
            },
            {
              "day": 104,
              "wealth": 1.0344
            },
            {
              "day": 112,
              "wealth": 1.1446
            },
            {
              "day": 120,
              "wealth": 1.1927
            },
            {
              "day": 128,
              "wealth": 1.1009
            },
            {
              "day": 136,
              "wealth": 1.0327
            },
            {
              "day": 144,
              "wealth": 0.9877
            },
            {
              "day": 152,
              "wealth": 0.9338
            },
            {
              "day": 160,
              "wealth": 0.8617
            },
            {
              "day": 168,
              "wealth": 0.8227
            },
            {
              "day": 176,
              "wealth": 0.7725
            },
            {
              "day": 184,
              "wealth": 0.7799
            },
            {
              "day": 192,
              "wealth": 0.7586
            },
            {
              "day": 200,
              "wealth": 0.7094
            },
            {
              "day": 208,
              "wealth": 0.6983
            },
            {
              "day": 216,
              "wealth": 0.7434
            },
            {
              "day": 224,
              "wealth": 0.7126
            },
            {
              "day": 232,
              "wealth": 0.761
            },
            {
              "day": 240,
              "wealth": 0.7656
            },
            {
              "day": 248,
              "wealth": 0.7618
            },
            {
              "day": 256,
              "wealth": 0.7739
            },
            {
              "day": 264,
              "wealth": 0.8048
            },
            {
              "day": 272,
              "wealth": 0.8604
            },
            {
              "day": 280,
              "wealth": 0.815
            },
            {
              "day": 288,
              "wealth": 0.8058
            },
            {
              "day": 296,
              "wealth": 0.8327
            },
            {
              "day": 304,
              "wealth": 0.8275
            },
            {
              "day": 312,
              "wealth": 0.8604
            },
            {
              "day": 320,
              "wealth": 0.914
            },
            {
              "day": 328,
              "wealth": 0.9129
            },
            {
              "day": 336,
              "wealth": 0.8927
            },
            {
              "day": 344,
              "wealth": 0.8952
            },
            {
              "day": 352,
              "wealth": 0.9271
            },
            {
              "day": 360,
              "wealth": 0.9208
            },
            {
              "day": 368,
              "wealth": 0.9036
            },
            {
              "day": 376,
              "wealth": 0.9178
            }
          ],
          "Risk Parity": [
            {
              "day": 0,
              "wealth": 1.0023
            },
            {
              "day": 8,
              "wealth": 1.0554
            },
            {
              "day": 16,
              "wealth": 1.0866
            },
            {
              "day": 24,
              "wealth": 1.0023
            },
            {
              "day": 32,
              "wealth": 0.9974
            },
            {
              "day": 40,
              "wealth": 1.0555
            },
            {
              "day": 48,
              "wealth": 1.0354
            },
            {
              "day": 56,
              "wealth": 1.0435
            },
            {
              "day": 64,
              "wealth": 1.0701
            },
            {
              "day": 72,
              "wealth": 0.9983
            },
            {
              "day": 80,
              "wealth": 0.9832
            },
            {
              "day": 88,
              "wealth": 1.0091
            },
            {
              "day": 96,
              "wealth": 0.9702
            },
            {
              "day": 104,
              "wealth": 0.9997
            },
            {
              "day": 112,
              "wealth": 1.0575
            },
            {
              "day": 120,
              "wealth": 1.1259
            },
            {
              "day": 128,
              "wealth": 1.0723
            },
            {
              "day": 136,
              "wealth": 1.0448
            },
            {
              "day": 144,
              "wealth": 1.0116
            },
            {
              "day": 152,
              "wealth": 0.9738
            },
            {
              "day": 160,
              "wealth": 0.9004
            },
            {
              "day": 168,
              "wealth": 0.8799
            },
            {
              "day": 176,
              "wealth": 0.8278
            },
            {
              "day": 184,
              "wealth": 0.8417
            },
            {
              "day": 192,
              "wealth": 0.8108
            },
            {
              "day": 200,
              "wealth": 0.7457
            },
            {
              "day": 208,
              "wealth": 0.7364
            },
            {
              "day": 216,
              "wealth": 0.7645
            },
            {
              "day": 224,
              "wealth": 0.7363
            },
            {
              "day": 232,
              "wealth": 0.7887
            },
            {
              "day": 240,
              "wealth": 0.791
            },
            {
              "day": 248,
              "wealth": 0.7878
            },
            {
              "day": 256,
              "wealth": 0.8047
            },
            {
              "day": 264,
              "wealth": 0.844
            },
            {
              "day": 272,
              "wealth": 0.9063
            },
            {
              "day": 280,
              "wealth": 0.8561
            },
            {
              "day": 288,
              "wealth": 0.845
            },
            {
              "day": 296,
              "wealth": 0.9019
            },
            {
              "day": 304,
              "wealth": 0.9083
            },
            {
              "day": 312,
              "wealth": 0.9168
            },
            {
              "day": 320,
              "wealth": 0.9743
            },
            {
              "day": 328,
              "wealth": 0.9935
            },
            {
              "day": 336,
              "wealth": 0.9747
            },
            {
              "day": 344,
              "wealth": 0.9877
            },
            {
              "day": 352,
              "wealth": 1.0381
            },
            {
              "day": 360,
              "wealth": 1.0519
            },
            {
              "day": 368,
              "wealth": 1.0336
            },
            {
              "day": 376,
              "wealth": 1.0709
            }
          ]
        }
      },
      "stability": {
        "rel_noise": 0.08,
        "trials": 25,
        "dispersion_max_sharpe": 0.5463,
        "dispersion_ledoit_wolf_ms": 0.521,
        "dispersion_robust_mv": 0.4254,
        "dispersion_equal_weight": 0.0
      },
      "diversification": {
        "method": "PortfolioDiversification (qiskit-finance 02)",
        "provenance": "CLASSICAL",
        "num_assets": 6,
        "num_clusters": 2,
        "qubo_binary_vars": 42,
        "total_binary_states": "2^42",
        "feasible_combinations": 15,
        "selected_representatives": [
          "MSFT",
          "TSLA"
        ],
        "objective_similarity_score": 5.395,
        "similarity_matrix": [
          [
            1.0,
            0.86,
            0.84,
            0.825,
            0.8,
            0.74
          ],
          [
            0.86,
            1.0,
            0.875,
            0.84,
            0.82,
            0.725
          ],
          [
            0.84,
            0.875,
            1.0,
            0.81,
            0.825,
            0.71
          ],
          [
            0.825,
            0.84,
            0.81,
            1.0,
            0.79,
            0.76
          ],
          [
            0.8,
            0.82,
            0.825,
            0.79,
            1.0,
            0.72
          ],
          [
            0.74,
            0.725,
            0.71,
            0.76,
            0.72,
            1.0
          ]
        ],
        "nodes": [
          {
            "id": "AAPL",
            "index": 0,
            "x": 0.9275,
            "y": -0.0764,
            "is_representative": false,
            "cluster_rep": "MSFT"
          },
          {
            "id": "MSFT",
            "index": 1,
            "x": 0.9382,
            "y": -0.1532,
            "is_representative": true,
            "cluster_rep": "MSFT"
          },
          {
            "id": "GOOGL",
            "index": 2,
            "x": 0.927,
            "y": -0.1895,
            "is_representative": false,
            "cluster_rep": "MSFT"
          },
          {
            "id": "NVDA",
            "index": 3,
            "x": 0.9195,
            "y": 0.0419,
            "is_representative": false,
            "cluster_rep": "MSFT"
          },
          {
            "id": "AMZN",
            "index": 4,
            "x": 0.9065,
            "y": -0.0962,
            "is_representative": false,
            "cluster_rep": "MSFT"
          },
          {
            "id": "TSLA",
            "index": 5,
            "x": 0.8472,
            "y": 0.518,
            "is_representative": true,
            "cluster_rep": "TSLA"
          }
        ],
        "edges": [
          {
            "from": "AAPL",
            "to": "MSFT",
            "similarity": 0.86
          },
          {
            "from": "GOOGL",
            "to": "MSFT",
            "similarity": 0.875
          },
          {
            "from": "NVDA",
            "to": "MSFT",
            "similarity": 0.84
          },
          {
            "from": "AMZN",
            "to": "MSFT",
            "similarity": 0.82
          }
        ]
      },
      "qasm": "OPENQASM 2.0;\ninclude \"qelib1.inc\";\nqreg q[6];\ncreg c[6];\nh q[0];\nh q[1];\nh q[2];\nh q[3];\nh q[4];\nh q[5];\nbarrier q[0], q[1], q[2], q[3], q[4], q[5];\nrz(0.0728) q[0];\nrz(0.0737) q[1];\nrz(0.0675) q[2];\nrz(0.0752) q[3];\nrz(0.0676) q[4];\nrz(0.0555) q[5];\ncx q[0],q[1];\nrz(0.7710) q[1];\ncx q[0],q[1];\ncx q[0],q[2];\nrz(0.7709) q[2];\ncx q[0],q[2];\ncx q[0],q[3];\nrz(0.7749) q[3];\ncx q[0],q[3];\ncx q[0],q[4];\nrz(0.7712) q[4];\ncx q[0],q[4];\ncx q[0],q[5];\nrz(0.7735) q[5];\ncx q[0],q[5];\ncx q[1],q[2];\nrz(0.7709) q[2];\ncx q[1],q[2];\ncx q[1],q[3];\nrz(0.7745) q[3];\ncx q[1],q[3];\ncx q[1],q[4];\nrz(0.7710) q[4];\ncx q[1],q[4];\ncx q[1],q[5];\nrz(0.7723) q[5];\ncx q[1],q[5];\ncx q[2],q[3];\nrz(0.7741) q[3];\ncx q[2],q[3];\ncx q[2],q[4];\nrz(0.7714) q[4];\ncx q[2],q[4];\ncx q[2],q[5];\nrz(0.7722) q[5];\ncx q[2],q[5];\ncx q[3],q[4];\nrz(0.7751) q[4];\ncx q[3],q[4];\ncx q[3],q[5];\nrz(0.7806) q[5];\ncx q[3],q[5];\ncx q[4],q[5];\nrz(0.7739) q[5];\ncx q[4],q[5];\nbarrier q[0], q[1], q[2], q[3], q[4], q[5];\nrx(2.8634) q[0];\nrx(2.8634) q[1];\nrx(2.8634) q[2];\nrx(2.8634) q[3];\nrx(2.8634) q[4];\nrx(2.8634) q[5];\nbarrier q[0], q[1], q[2], q[3], q[4], q[5];\nrz(0.0393) q[0];\nrz(0.0398) q[1];\nrz(0.0365) q[2];\nrz(0.0406) q[3];\nrz(0.0365) q[4];\nrz(0.0300) q[5];\ncx q[0],q[1];\nrz(0.4162) q[1];\ncx q[0],q[1];\ncx q[0],q[2];\nrz(0.4162) q[2];\ncx q[0],q[2];\ncx q[0],q[3];\nrz(0.4184) q[3];\ncx q[0],q[3];\ncx q[0],q[4];\nrz(0.4163) q[4];\ncx q[0],q[4];\ncx q[0],q[5];\nrz(0.4176) q[5];\ncx q[0],q[5];\ncx q[1],q[2];\nrz(0.4162) q[2];\ncx q[1],q[2];\ncx q[1],q[3];\nrz(0.4181) q[3];\ncx q[1],q[3];\ncx q[1],q[4];\nrz(0.4162) q[4];\ncx q[1],q[4];\ncx q[1],q[5];\nrz(0.4169) q[5];\ncx q[1],q[5];\ncx q[2],q[3];\nrz(0.4179) q[3];\ncx q[2],q[3];\ncx q[2],q[4];\nrz(0.4164) q[4];\ncx q[2],q[4];\ncx q[2],q[5];\nrz(0.4169) q[5];\ncx q[2],q[5];\ncx q[3],q[4];\nrz(0.4184) q[4];\ncx q[3],q[4];\ncx q[3],q[5];\nrz(0.4214) q[5];\ncx q[3],q[5];\ncx q[4],q[5];\nrz(0.4178) q[5];\ncx q[4],q[5];\nbarrier q[0], q[1], q[2], q[3], q[4], q[5];\nrx(3.0014) q[0];\nrx(3.0014) q[1];\nrx(3.0014) q[2];\nrx(3.0014) q[3];\nrx(3.0014) q[4];\nrx(3.0014) q[5];\nbarrier q[0], q[1], q[2], q[3], q[4], q[5];\nmeasure q[0] -> c[0];\nmeasure q[1] -> c[1];\nmeasure q[2] -> c[2];\nmeasure q[3] -> c[3];\nmeasure q[4] -> c[4];\nmeasure q[5] -> c[5];",
      "references": [
        "qiskit-finance 01_portfolio_optimization.ipynb (Apache-2.0)",
        "qiskit-finance 02_portfolio_diversification.ipynb (Apache-2.0)",
        "portfolio_optimization_101 (Ledoit-Wolf, Max-Sharpe, Risk Parity, Robust MV, Rolling Backtest)",
        "dwave-portfolio-optimization (Apache-2.0, multi-period rebalancing & static CSV)"
      ]
    },
    "portfolio_qiskit_4q": {
      "module": "portfolio_management_diversification",
      "dataset_name": "Qiskit Finance 01_portfolio_optimization (4-Asset Seed=123)",
      "data_provenance": "BENCHMARK SYNTHETIC (qiskit-finance RandomDataProvider spec)",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "cvxpy_available": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
      "solver_label": "QAOA (p=2, warm_start, COBYLA)",
      "qaoa": {
        "reps": 2,
        "init_strategy": "warm_start",
        "optimizer": "COBYLA",
        "optimizer_note": "",
        "convergence_trace": [
          10.64254,
          8.73424,
          4.4679,
          7.64958,
          4.24079,
          2.91211,
          4.04297,
          2.44882,
          2.79059,
          2.34408,
          2.47491,
          2.39602
        ]
      },
      "multi_period": {
        "source": "dwave-portfolio-optimization/src/multi_period.py (Apache-2.0 concept)",
        "periods": 4,
        "total_tx_cost": 1.312,
        "final_wealth_qaoa": 153.54,
        "final_wealth_eq": 112.99,
        "schedule": [
          {
            "period": "P1",
            "selected": [
              "TICKER0",
              "TICKER2"
            ],
            "turnover_pct": 0.0,
            "tx_cost_paid": 0.0,
            "wealth_qaoa": 105.8,
            "wealth_eq": 99.75
          },
          {
            "period": "P2",
            "selected": [
              "TICKER0",
              "TICKER2",
              "TICKER3"
            ],
            "turnover_pct": 50.0,
            "tx_cost_paid": 0.264,
            "wealth_qaoa": 130.95,
            "wealth_eq": 113.79
          },
          {
            "period": "P3",
            "selected": [
              "TICKER2",
              "TICKER3"
            ],
            "turnover_pct": 50.0,
            "tx_cost_paid": 0.327,
            "wealth_qaoa": 143.95,
            "wealth_eq": 110.03
          },
          {
            "period": "P4",
            "selected": [
              "TICKER0",
              "TICKER2"
            ],
            "turnover_pct": 100.0,
            "tx_cost_paid": 0.72,
            "wealth_qaoa": 153.54,
            "wealth_eq": 112.99
          }
        ]
      },
      "assets": [
        {
          "id": "TICKER0",
          "mu": 0.0153,
          "vol": 0.21,
          "sector": "A",
          "esg": 72.0,
          "lot": 1.0
        },
        {
          "id": "TICKER1",
          "mu": -0.0079,
          "vol": 0.19,
          "sector": "B",
          "esg": 65.0,
          "lot": 1.0
        },
        {
          "id": "TICKER2",
          "mu": 0.0005,
          "vol": 0.23,
          "sector": "A",
          "esg": 81.0,
          "lot": 1.0
        },
        {
          "id": "TICKER3",
          "mu": 0.0291,
          "vol": 0.24,
          "sector": "C",
          "esg": 76.0,
          "lot": 1.0
        }
      ],
      "constraints": {
        "budget": 2,
        "risk_factor": 0.5,
        "penalty_alpha": 4.0,
        "sector_cap": 2,
        "esg_min": 55.0,
        "tx_cost": 0.005,
        "w_max": 0.6,
        "shrinkage": 0.25,
        "ledoit_wolf_delta": 0.1452
      },
      "qubo_ising": {
        "Q": [
          [
            -11.99825,
            16.00958,
            15.9942,
            16.01764
          ],
          [
            0.0,
            -11.97905,
            16.01792,
            15.99635
          ],
          [
            0.0,
            0.0,
            -11.96905,
            16.00994
          ],
          [
            0.0,
            0.0,
            0.0,
            -11.9953
          ]
        ],
        "h": [
          -6.00623,
          -6.01644,
          -6.02099,
          -6.00833
        ],
        "J": [
          [
            0.0,
            4.00239,
            3.99855,
            4.00441
          ],
          [
            0.0,
            0.0,
            4.00448,
            3.99909
          ],
          [
            0.0,
            0.0,
            0.0,
            4.00248
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0
          ]
        ],
        "offset": 16.05058,
        "gammas": [
          0.8,
          1.8063
        ],
        "betas": [
          1.8513,
          0.227
        ]
      },
      "quantum_solution": {
        "idx": 12,
        "bitstring": "0011",
        "selected": [
          "TICKER2",
          "TICKER3"
        ],
        "x": [
          0.0,
          0.0,
          1.0,
          1.0
        ],
        "objective_full": 0.055585999999999997,
        "qubo_base_obj": 0.03558599999999999,
        "expected_return": 0.0148,
        "volatility": 0.1805,
        "sharpe": -0.084,
        "feasible": true,
        "cardinality_diff": 0,
        "sector_violations": 0,
        "avg_esg": 78.5,
        "turnover_units": 4,
        "probability": 0.2285
      },
      "exact_reference": {
        "idx": 10,
        "bitstring": "0101",
        "selected": [
          "TICKER1",
          "TICKER3"
        ],
        "x": [
          0.0,
          1.0,
          0.0,
          1.0
        ],
        "objective_full": 0.032002,
        "qubo_base_obj": 0.022002000000000004,
        "expected_return": 0.0106,
        "volatility": 0.147,
        "sharpe": -0.132,
        "feasible": true,
        "cardinality_diff": 0,
        "sector_violations": 0,
        "avg_esg": 70.5,
        "turnover_units": 2,
        "provenance": "CLASSICAL"
      },
      "feasible_probability": 0.8994,
      "feasible_states_count": 6,
      "optimality_gap": 0.02358,
      "top_candidates": [
        {
          "idx": 12,
          "bitstring": "0011",
          "selected": [
            "TICKER2",
            "TICKER3"
          ],
          "x": [
            0.0,
            0.0,
            1.0,
            1.0
          ],
          "objective_full": 0.055585999999999997,
          "qubo_base_obj": 0.03558599999999999,
          "expected_return": 0.0148,
          "volatility": 0.1805,
          "sharpe": -0.084,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 78.5,
          "turnover_units": 4,
          "probability": 0.2285
        },
        {
          "idx": 5,
          "bitstring": "1010",
          "selected": [
            "TICKER0",
            "TICKER2"
          ],
          "x": [
            1.0,
            0.0,
            1.0,
            0.0
          ],
          "objective_full": 0.03690399999999999,
          "qubo_base_obj": 0.026903999999999994,
          "expected_return": 0.0079,
          "volatility": 0.1461,
          "sharpe": -0.151,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 76.5,
          "turnover_units": 2,
          "probability": 0.1688
        },
        {
          "idx": 9,
          "bitstring": "1001",
          "selected": [
            "TICKER0",
            "TICKER3"
          ],
          "x": [
            1.0,
            0.0,
            0.0,
            1.0
          ],
          "objective_full": 0.034089999999999995,
          "qubo_base_obj": 0.024089999999999993,
          "expected_return": 0.0222,
          "volatility": 0.1851,
          "sharpe": -0.042,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 74.0,
          "turnover_units": 2,
          "probability": 0.157
        },
        {
          "idx": 10,
          "bitstring": "0101",
          "selected": [
            "TICKER1",
            "TICKER3"
          ],
          "x": [
            0.0,
            1.0,
            0.0,
            1.0
          ],
          "objective_full": 0.032002,
          "qubo_base_obj": 0.022002000000000004,
          "expected_return": 0.0106,
          "volatility": 0.147,
          "sharpe": -0.132,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 70.5,
          "turnover_units": 2,
          "probability": 0.1285
        },
        {
          "idx": 6,
          "bitstring": "0110",
          "selected": [
            "TICKER1",
            "TICKER2"
          ],
          "x": [
            0.0,
            1.0,
            1.0,
            0.0
          ],
          "objective_full": 0.079817,
          "qubo_base_obj": 0.069817,
          "expected_return": -0.0037,
          "volatility": 0.1767,
          "sharpe": -0.191,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 73.0,
          "turnover_units": 2,
          "probability": 0.1283
        },
        {
          "idx": 3,
          "bitstring": "1100",
          "selected": [
            "TICKER0",
            "TICKER1"
          ],
          "x": [
            1.0,
            1.0,
            0.0,
            0.0
          ],
          "objective_full": 0.042276,
          "qubo_base_obj": 0.042276,
          "expected_return": 0.0037,
          "volatility": 0.1576,
          "sharpe": -0.167,
          "feasible": true,
          "cardinality_diff": 0,
          "sector_violations": 0,
          "avg_esg": 68.5,
          "turnover_units": 0,
          "probability": 0.0884
        },
        {
          "idx": 8,
          "bitstring": "0001",
          "selected": [
            "TICKER3"
          ],
          "x": [
            0.0,
            0.0,
            0.0,
            1.0
          ],
          "objective_full": 4.0146999999999995,
          "qubo_base_obj": 3.9997,
          "expected_return": 0.0291,
          "volatility": 0.24,
          "sharpe": -0.004,
          "feasible": false,
          "cardinality_diff": -1,
          "sector_violations": 0,
          "avg_esg": 76.0,
          "turnover_units": 3,
          "probability": 0.0222
        },
        {
          "idx": 4,
          "bitstring": "0010",
          "selected": [
            "TICKER2"
          ],
          "x": [
            0.0,
            0.0,
            1.0,
            0.0
          ],
          "objective_full": 4.04095,
          "qubo_base_obj": 4.02595,
          "expected_return": 0.0005,
          "volatility": 0.23,
          "sharpe": -0.128,
          "feasible": false,
          "cardinality_diff": -1,
          "sector_violations": 0,
          "avg_esg": 81.0,
          "turnover_units": 3,
          "probability": 0.0219
        }
      ],
      "classical_baselines": [
        {
          "name": "Equal Weight (1/N)",
          "note": "Zero estimation error benchmark",
          "provenance": "CLASSICAL",
          "expected_return": 0.0092,
          "volatility": 0.1327,
          "sharpe": -0.156,
          "weights": {
            "TICKER0": 0.25,
            "TICKER1": 0.25,
            "TICKER2": 0.25,
            "TICKER3": 0.25
          }
        },
        {
          "name": "Min-Variance (QP)",
          "note": "CVXPY-equivalent SLSQP QP",
          "provenance": "CLASSICAL",
          "expected_return": 0.0075,
          "volatility": 0.1312,
          "sharpe": -0.171,
          "weights": {
            "TICKER0": 0.2665,
            "TICKER1": 0.3241,
            "TICKER2": 0.2071,
            "TICKER3": 0.2022
          }
        },
        {
          "name": "Max-Sharpe (Tangency)",
          "note": "Homogenized QP; sensitive to \u03bc",
          "provenance": "CLASSICAL",
          "expected_return": 0.0075,
          "volatility": 0.1312,
          "sharpe": -0.171,
          "weights": {
            "TICKER0": 0.2665,
            "TICKER1": 0.3241,
            "TICKER2": 0.2071,
            "TICKER3": 0.2022
          }
        },
        {
          "name": "Max-Sharpe + Ledoit-Wolf",
          "note": "Shrinkage \u03b4=0.15",
          "provenance": "CLASSICAL",
          "expected_return": 0.0075,
          "volatility": 0.1313,
          "sharpe": -0.171,
          "weights": {
            "TICKER0": 0.2712,
            "TICKER1": 0.3079,
            "TICKER2": 0.2245,
            "TICKER3": 0.1963
          }
        },
        {
          "name": "Risk Parity (ERC)",
          "note": "Equal risk contribution, ignores \u03bc",
          "provenance": "CLASSICAL",
          "expected_return": 0.0086,
          "volatility": 0.1318,
          "sharpe": -0.163,
          "weights": {
            "TICKER0": 0.2598,
            "TICKER1": 0.2745,
            "TICKER2": 0.2379,
            "TICKER3": 0.2278
          }
        },
        {
          "name": "Robust Mean-Variance",
          "note": "Ellipsoidal \u03bc uncertainty (\u03ba=0.45)",
          "provenance": "CLASSICAL",
          "expected_return": 0.0119,
          "volatility": 0.1362,
          "sharpe": -0.133,
          "weights": {
            "TICKER0": 0.3078,
            "TICKER1": 0.1991,
            "TICKER2": 0.1961,
            "TICKER3": 0.297
          }
        }
      ],
      "efficient_frontier": {
        "sample": [
          {
            "target": -0.0079,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": -0.0057,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": -0.0035,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": -0.0014,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": 0.0008,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": 0.003,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": 0.0052,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": 0.0073,
            "ret": 0.0075,
            "vol": 0.1312
          },
          {
            "target": 0.0095,
            "ret": 0.0095,
            "vol": 0.1323
          },
          {
            "target": 0.0117,
            "ret": 0.0117,
            "vol": 0.1358
          },
          {
            "target": 0.0139,
            "ret": 0.0139,
            "vol": 0.1415
          },
          {
            "target": 0.016,
            "ret": 0.016,
            "vol": 0.1492
          },
          {
            "target": 0.0182,
            "ret": 0.0182,
            "vol": 0.1586
          },
          {
            "target": 0.0204,
            "ret": 0.0204,
            "vol": 0.1697
          },
          {
            "target": 0.0226,
            "ret": 0.0226,
            "vol": 0.1828
          },
          {
            "target": 0.0247,
            "ret": 0.0236,
            "vol": 0.1904
          },
          {
            "target": 0.0269,
            "ret": 0.0236,
            "vol": 0.1904
          },
          {
            "target": 0.0291,
            "ret": 0.0236,
            "vol": 0.1904
          }
        ],
        "shrunk": [
          {
            "target": -0.0079,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": -0.0057,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": -0.0035,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": -0.0014,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": 0.0008,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": 0.003,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": 0.0052,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": 0.0073,
            "ret": 0.0075,
            "vol": 0.1257
          },
          {
            "target": 0.0095,
            "ret": 0.0095,
            "vol": 0.1268
          },
          {
            "target": 0.0117,
            "ret": 0.0117,
            "vol": 0.1303
          },
          {
            "target": 0.0139,
            "ret": 0.0139,
            "vol": 0.1361
          },
          {
            "target": 0.016,
            "ret": 0.016,
            "vol": 0.1439
          },
          {
            "target": 0.0182,
            "ret": 0.0182,
            "vol": 0.1533
          },
          {
            "target": 0.0204,
            "ret": 0.0204,
            "vol": 0.1643
          },
          {
            "target": 0.0226,
            "ret": 0.0226,
            "vol": 0.1775
          },
          {
            "target": 0.0247,
            "ret": 0.0236,
            "vol": 0.1848
          },
          {
            "target": 0.0269,
            "ret": 0.0236,
            "vol": 0.1848
          },
          {
            "target": 0.0291,
            "ret": 0.0236,
            "vol": 0.1848
          }
        ]
      },
      "backtest": {
        "summary": {
          "Equal Weight (1/N)": {
            "ann_return": 0.0928,
            "ann_vol": 0.1397,
            "sharpe": 0.449,
            "max_drawdown": -0.1215,
            "avg_turnover": 0.0556
          },
          "Min-Variance": {
            "ann_return": 0.0612,
            "ann_vol": 0.1429,
            "sharpe": 0.218,
            "max_drawdown": -0.1143,
            "avg_turnover": 0.2053
          },
          "Max-Sharpe (Sample)": {
            "ann_return": 0.2027,
            "ann_vol": 0.2185,
            "sharpe": 0.79,
            "max_drawdown": -0.1511,
            "avg_turnover": 0.4579
          },
          "Max-Sharpe (Ledoit-Wolf)": {
            "ann_return": 0.2036,
            "ann_vol": 0.2155,
            "sharpe": 0.806,
            "max_drawdown": -0.1502,
            "avg_turnover": 0.4759
          },
          "Risk Parity": {
            "ann_return": 0.084,
            "ann_vol": 0.1402,
            "sharpe": 0.385,
            "max_drawdown": -0.1206,
            "avg_turnover": 0.1016
          }
        },
        "wealth_curves": {
          "Equal Weight (1/N)": [
            {
              "day": 0,
              "wealth": 1.0066
            },
            {
              "day": 8,
              "wealth": 0.9727
            },
            {
              "day": 16,
              "wealth": 0.9889
            },
            {
              "day": 24,
              "wealth": 1.0314
            },
            {
              "day": 32,
              "wealth": 1.0559
            },
            {
              "day": 40,
              "wealth": 1.0102
            },
            {
              "day": 48,
              "wealth": 1.0277
            },
            {
              "day": 56,
              "wealth": 1.0081
            },
            {
              "day": 64,
              "wealth": 1.0556
            },
            {
              "day": 72,
              "wealth": 1.0493
            },
            {
              "day": 80,
              "wealth": 1.0684
            },
            {
              "day": 88,
              "wealth": 1.0896
            },
            {
              "day": 96,
              "wealth": 1.1055
            },
            {
              "day": 104,
              "wealth": 1.1321
            },
            {
              "day": 112,
              "wealth": 1.1234
            },
            {
              "day": 120,
              "wealth": 1.1451
            },
            {
              "day": 128,
              "wealth": 1.1692
            },
            {
              "day": 136,
              "wealth": 1.1756
            },
            {
              "day": 144,
              "wealth": 1.2114
            },
            {
              "day": 152,
              "wealth": 1.1445
            },
            {
              "day": 160,
              "wealth": 1.1576
            },
            {
              "day": 168,
              "wealth": 1.1139
            },
            {
              "day": 176,
              "wealth": 1.1056
            },
            {
              "day": 184,
              "wealth": 1.1267
            },
            {
              "day": 192,
              "wealth": 1.1476
            },
            {
              "day": 200,
              "wealth": 1.1339
            },
            {
              "day": 208,
              "wealth": 1.1058
            },
            {
              "day": 216,
              "wealth": 1.1214
            },
            {
              "day": 224,
              "wealth": 1.1289
            },
            {
              "day": 232,
              "wealth": 1.1402
            },
            {
              "day": 240,
              "wealth": 1.1204
            },
            {
              "day": 248,
              "wealth": 1.098
            },
            {
              "day": 256,
              "wealth": 1.0857
            },
            {
              "day": 264,
              "wealth": 1.1017
            },
            {
              "day": 272,
              "wealth": 1.0896
            },
            {
              "day": 280,
              "wealth": 1.1985
            },
            {
              "day": 288,
              "wealth": 1.2115
            },
            {
              "day": 296,
              "wealth": 1.2173
            },
            {
              "day": 304,
              "wealth": 1.1516
            },
            {
              "day": 312,
              "wealth": 1.1118
            },
            {
              "day": 320,
              "wealth": 1.1384
            },
            {
              "day": 328,
              "wealth": 1.1029
            },
            {
              "day": 336,
              "wealth": 1.1138
            },
            {
              "day": 344,
              "wealth": 1.1036
            },
            {
              "day": 352,
              "wealth": 1.1146
            },
            {
              "day": 360,
              "wealth": 1.12
            },
            {
              "day": 368,
              "wealth": 1.1165
            },
            {
              "day": 376,
              "wealth": 1.1171
            }
          ],
          "Min-Variance": [
            {
              "day": 0,
              "wealth": 1.0074
            },
            {
              "day": 8,
              "wealth": 0.9725
            },
            {
              "day": 16,
              "wealth": 0.9853
            },
            {
              "day": 24,
              "wealth": 1.0143
            },
            {
              "day": 32,
              "wealth": 1.0344
            },
            {
              "day": 40,
              "wealth": 0.9924
            },
            {
              "day": 48,
              "wealth": 0.9932
            },
            {
              "day": 56,
              "wealth": 0.9651
            },
            {
              "day": 64,
              "wealth": 0.9983
            },
            {
              "day": 72,
              "wealth": 1.0052
            },
            {
              "day": 80,
              "wealth": 1.0302
            },
            {
              "day": 88,
              "wealth": 1.0481
            },
            {
              "day": 96,
              "wealth": 1.0401
            },
            {
              "day": 104,
              "wealth": 1.0545
            },
            {
              "day": 112,
              "wealth": 1.0517
            },
            {
              "day": 120,
              "wealth": 1.0882
            },
            {
              "day": 128,
              "wealth": 1.0988
            },
            {
              "day": 136,
              "wealth": 1.1051
            },
            {
              "day": 144,
              "wealth": 1.1433
            },
            {
              "day": 152,
              "wealth": 1.1006
            },
            {
              "day": 160,
              "wealth": 1.1148
            },
            {
              "day": 168,
              "wealth": 1.0692
            },
            {
              "day": 176,
              "wealth": 1.0529
            },
            {
              "day": 184,
              "wealth": 1.0864
            },
            {
              "day": 192,
              "wealth": 1.0973
            },
            {
              "day": 200,
              "wealth": 1.0873
            },
            {
              "day": 208,
              "wealth": 1.0624
            },
            {
              "day": 216,
              "wealth": 1.0717
            },
            {
              "day": 224,
              "wealth": 1.0771
            },
            {
              "day": 232,
              "wealth": 1.0876
            },
            {
              "day": 240,
              "wealth": 1.0554
            },
            {
              "day": 248,
              "wealth": 1.0376
            },
            {
              "day": 256,
              "wealth": 1.0232
            },
            {
              "day": 264,
              "wealth": 1.0393
            },
            {
              "day": 272,
              "wealth": 1.026
            },
            {
              "day": 280,
              "wealth": 1.1307
            },
            {
              "day": 288,
              "wealth": 1.1432
            },
            {
              "day": 296,
              "wealth": 1.147
            },
            {
              "day": 304,
              "wealth": 1.0874
            },
            {
              "day": 312,
              "wealth": 1.0532
            },
            {
              "day": 320,
              "wealth": 1.0779
            },
            {
              "day": 328,
              "wealth": 1.0472
            },
            {
              "day": 336,
              "wealth": 1.0601
            },
            {
              "day": 344,
              "wealth": 1.0484
            },
            {
              "day": 352,
              "wealth": 1.0594
            },
            {
              "day": 360,
              "wealth": 1.0629
            },
            {
              "day": 368,
              "wealth": 1.0617
            },
            {
              "day": 376,
              "wealth": 1.0651
            }
          ],
          "Max-Sharpe (Sample)": [
            {
              "day": 0,
              "wealth": 1.0065
            },
            {
              "day": 8,
              "wealth": 0.9746
            },
            {
              "day": 16,
              "wealth": 0.9854
            },
            {
              "day": 24,
              "wealth": 1.0312
            },
            {
              "day": 32,
              "wealth": 1.0661
            },
            {
              "day": 40,
              "wealth": 1.0485
            },
            {
              "day": 48,
              "wealth": 1.0935
            },
            {
              "day": 56,
              "wealth": 1.0404
            },
            {
              "day": 64,
              "wealth": 1.106
            },
            {
              "day": 72,
              "wealth": 1.1077
            },
            {
              "day": 80,
              "wealth": 1.0948
            },
            {
              "day": 88,
              "wealth": 1.1244
            },
            {
              "day": 96,
              "wealth": 1.1417
            },
            {
              "day": 104,
              "wealth": 1.1792
            },
            {
              "day": 112,
              "wealth": 1.1397
            },
            {
              "day": 120,
              "wealth": 1.1355
            },
            {
              "day": 128,
              "wealth": 1.1783
            },
            {
              "day": 136,
              "wealth": 1.1979
            },
            {
              "day": 144,
              "wealth": 1.2232
            },
            {
              "day": 152,
              "wealth": 1.1222
            },
            {
              "day": 160,
              "wealth": 1.1456
            },
            {
              "day": 168,
              "wealth": 1.1104
            },
            {
              "day": 176,
              "wealth": 1.1175
            },
            {
              "day": 184,
              "wealth": 1.1483
            },
            {
              "day": 192,
              "wealth": 1.2357
            },
            {
              "day": 200,
              "wealth": 1.1604
            },
            {
              "day": 208,
              "wealth": 1.0878
            },
            {
              "day": 216,
              "wealth": 1.1411
            },
            {
              "day": 224,
              "wealth": 1.1788
            },
            {
              "day": 232,
              "wealth": 1.177
            },
            {
              "day": 240,
              "wealth": 1.2556
            },
            {
              "day": 248,
              "wealth": 1.1887
            },
            {
              "day": 256,
              "wealth": 1.2839
            },
            {
              "day": 264,
              "wealth": 1.3041
            },
            {
              "day": 272,
              "wealth": 1.2988
            },
            {
              "day": 280,
              "wealth": 1.4239
            },
            {
              "day": 288,
              "wealth": 1.3859
            },
            {
              "day": 296,
              "wealth": 1.3691
            },
            {
              "day": 304,
              "wealth": 1.2388
            },
            {
              "day": 312,
              "wealth": 1.2765
            },
            {
              "day": 320,
              "wealth": 1.3086
            },
            {
              "day": 328,
              "wealth": 1.3059
            },
            {
              "day": 336,
              "wealth": 1.3065
            },
            {
              "day": 344,
              "wealth": 1.2596
            },
            {
              "day": 352,
              "wealth": 1.2656
            },
            {
              "day": 360,
              "wealth": 1.279
            },
            {
              "day": 368,
              "wealth": 1.2722
            },
            {
              "day": 376,
              "wealth": 1.2899
            }
          ],
          "Max-Sharpe (Ledoit-Wolf)": [
            {
              "day": 0,
              "wealth": 1.0063
            },
            {
              "day": 8,
              "wealth": 0.9746
            },
            {
              "day": 16,
              "wealth": 0.9858
            },
            {
              "day": 24,
              "wealth": 1.03
            },
            {
              "day": 32,
              "wealth": 1.0636
            },
            {
              "day": 40,
              "wealth": 1.0588
            },
            {
              "day": 48,
              "wealth": 1.1006
            },
            {
              "day": 56,
              "wealth": 1.0472
            },
            {
              "day": 64,
              "wealth": 1.1107
            },
            {
              "day": 72,
              "wealth": 1.1101
            },
            {
              "day": 80,
              "wealth": 1.0984
            },
            {
              "day": 88,
              "wealth": 1.1258
            },
            {
              "day": 96,
              "wealth": 1.1478
            },
            {
              "day": 104,
              "wealth": 1.1864
            },
            {
              "day": 112,
              "wealth": 1.148
            },
            {
              "day": 120,
              "wealth": 1.145
            },
            {
              "day": 128,
              "wealth": 1.1908
            },
            {
              "day": 136,
              "wealth": 1.2135
            },
            {
              "day": 144,
              "wealth": 1.238
            },
            {
              "day": 152,
              "wealth": 1.1383
            },
            {
              "day": 160,
              "wealth": 1.1591
            },
            {
              "day": 168,
              "wealth": 1.124
            },
            {
              "day": 176,
              "wealth": 1.1302
            },
            {
              "day": 184,
              "wealth": 1.1546
            },
            {
              "day": 192,
              "wealth": 1.2351
            },
            {
              "day": 200,
              "wealth": 1.1691
            },
            {
              "day": 208,
              "wealth": 1.1008
            },
            {
              "day": 216,
              "wealth": 1.154
            },
            {
              "day": 224,
              "wealth": 1.1919
            },
            {
              "day": 232,
              "wealth": 1.1896
            },
            {
              "day": 240,
              "wealth": 1.2691
            },
            {
              "day": 248,
              "wealth": 1.2014
            },
            {
              "day": 256,
              "wealth": 1.2913
            },
            {
              "day": 264,
              "wealth": 1.3114
            },
            {
              "day": 272,
              "wealth": 1.3042
            },
            {
              "day": 280,
              "wealth": 1.4299
            },
            {
              "day": 288,
              "wealth": 1.3917
            },
            {
              "day": 296,
              "wealth": 1.3758
            },
            {
              "day": 304,
              "wealth": 1.2542
            },
            {
              "day": 312,
              "wealth": 1.2779
            },
            {
              "day": 320,
              "wealth": 1.3103
            },
            {
              "day": 328,
              "wealth": 1.3076
            },
            {
              "day": 336,
              "wealth": 1.3082
            },
            {
              "day": 344,
              "wealth": 1.2612
            },
            {
              "day": 352,
              "wealth": 1.2672
            },
            {
              "day": 360,
              "wealth": 1.2806
            },
            {
              "day": 368,
              "wealth": 1.2719
            },
            {
              "day": 376,
              "wealth": 1.2931
            }
          ],
          "Risk Parity": [
            {
              "day": 0,
              "wealth": 1.0071
            },
            {
              "day": 8,
              "wealth": 0.9727
            },
            {
              "day": 16,
              "wealth": 0.9871
            },
            {
              "day": 24,
              "wealth": 1.025
            },
            {
              "day": 32,
              "wealth": 1.048
            },
            {
              "day": 40,
              "wealth": 1.0043
            },
            {
              "day": 48,
              "wealth": 1.0173
            },
            {
              "day": 56,
              "wealth": 0.9946
            },
            {
              "day": 64,
              "wealth": 1.0384
            },
            {
              "day": 72,
              "wealth": 1.0367
            },
            {
              "day": 80,
              "wealth": 1.0584
            },
            {
              "day": 88,
              "wealth": 1.0792
            },
            {
              "day": 96,
              "wealth": 1.0852
            },
            {
              "day": 104,
              "wealth": 1.1069
            },
            {
              "day": 112,
              "wealth": 1.1043
            },
            {
              "day": 120,
              "wealth": 1.1327
            },
            {
              "day": 128,
              "wealth": 1.1483
            },
            {
              "day": 136,
              "wealth": 1.1527
            },
            {
              "day": 144,
              "wealth": 1.1901
            },
            {
              "day": 152,
              "wealth": 1.1311
            },
            {
              "day": 160,
              "wealth": 1.1462
            },
            {
              "day": 168,
              "wealth": 1.1005
            },
            {
              "day": 176,
              "wealth": 1.0892
            },
            {
              "day": 184,
              "wealth": 1.1183
            },
            {
              "day": 192,
              "wealth": 1.1349
            },
            {
              "day": 200,
              "wealth": 1.1225
            },
            {
              "day": 208,
              "wealth": 1.0955
            },
            {
              "day": 216,
              "wealth": 1.1086
            },
            {
              "day": 224,
              "wealth": 1.1149
            },
            {
              "day": 232,
              "wealth": 1.1259
            },
            {
              "day": 240,
              "wealth": 1.1031
            },
            {
              "day": 248,
              "wealth": 1.0821
            },
            {
              "day": 256,
              "wealth": 1.0686
            },
            {
              "day": 264,
              "wealth": 1.0847
            },
            {
              "day": 272,
              "wealth": 1.072
            },
            {
              "day": 280,
              "wealth": 1.1803
            },
            {
              "day": 288,
              "wealth": 1.1935
            },
            {
              "day": 296,
              "wealth": 1.1989
            },
            {
              "day": 304,
              "wealth": 1.1352
            },
            {
              "day": 312,
              "wealth": 1.0961
            },
            {
              "day": 320,
              "wealth": 1.1224
            },
            {
              "day": 328,
              "wealth": 1.0877
            },
            {
              "day": 336,
              "wealth": 1.0989
            },
            {
              "day": 344,
              "wealth": 1.0881
            },
            {
              "day": 352,
              "wealth": 1.0988
            },
            {
              "day": 360,
              "wealth": 1.1038
            },
            {
              "day": 368,
              "wealth": 1.1008
            },
            {
              "day": 376,
              "wealth": 1.1026
            }
          ]
        }
      },
      "stability": {
        "rel_noise": 0.08,
        "trials": 25,
        "dispersion_max_sharpe": 0.6328,
        "dispersion_ledoit_wolf_ms": 0.6331,
        "dispersion_robust_mv": 0.4999,
        "dispersion_equal_weight": 0.0
      },
      "diversification": {
        "method": "PortfolioDiversification (qiskit-finance 02)",
        "provenance": "CLASSICAL",
        "num_assets": 4,
        "num_clusters": 2,
        "qubo_binary_vars": 20,
        "total_binary_states": 1048576,
        "feasible_combinations": 6,
        "selected_representatives": [
          "TICKER0",
          "TICKER1"
        ],
        "objective_similarity_score": 3.38,
        "similarity_matrix": [
          [
            1.0,
            0.62,
            0.44,
            0.675
          ],
          [
            0.62,
            1.0,
            0.705,
            0.46
          ],
          [
            0.44,
            0.705,
            1.0,
            0.59
          ],
          [
            0.675,
            0.46,
            0.59,
            1.0
          ]
        ],
        "nodes": [
          {
            "id": "TICKER0",
            "index": 0,
            "x": -0.8248,
            "y": 0.4112,
            "is_representative": true,
            "cluster_rep": "TICKER0"
          },
          {
            "id": "TICKER1",
            "index": 1,
            "x": -0.8428,
            "y": -0.361,
            "is_representative": true,
            "cluster_rep": "TICKER1"
          },
          {
            "id": "TICKER2",
            "index": 2,
            "x": -0.8257,
            "y": -0.4295,
            "is_representative": false,
            "cluster_rep": "TICKER1"
          },
          {
            "id": "TICKER3",
            "index": 3,
            "x": -0.8203,
            "y": 0.3898,
            "is_representative": false,
            "cluster_rep": "TICKER0"
          }
        ],
        "edges": [
          {
            "from": "TICKER2",
            "to": "TICKER1",
            "similarity": 0.705
          },
          {
            "from": "TICKER3",
            "to": "TICKER0",
            "similarity": 0.675
          }
        ]
      },
      "qasm": "OPENQASM 2.0;\ninclude \"qelib1.inc\";\nqreg q[4];\ncreg c[4];\nh q[0];\nh q[1];\nh q[2];\nh q[3];\nrz(-9.609968) q[0];\nrz(-9.626298) q[1];\nrz(-9.633583) q[2];\nrz(-9.613331) q[3];\ncx q[0],q[1];\nrz(6.403830) q[1];\ncx q[0],q[1];\ncx q[0],q[2];\nrz(6.397682) q[2];\ncx q[0],q[2];\ncx q[0],q[3];\nrz(6.407056) q[3];\ncx q[0],q[3];\ncx q[1],q[2];\nrz(6.407167) q[2];\ncx q[1],q[2];\ncx q[1],q[3];\nrz(6.398541) q[3];\ncx q[1],q[3];\ncx q[2],q[3];\nrz(6.403974) q[3];\ncx q[2],q[3];\nrx(3.702600) q[0];\nrx(3.702600) q[1];\nrx(3.702600) q[2];\nrx(3.702600) q[3];\nrz(-21.698106) q[0];\nrz(-21.734978) q[1];\nrz(-21.751426) q[2];\nrz(-21.705700) q[3];\ncx q[0],q[1];\nrz(14.459049) q[1];\ncx q[0],q[1];\ncx q[0],q[2];\nrz(14.445165) q[2];\ncx q[0],q[2];\ncx q[0],q[3];\nrz(14.466332) q[3];\ncx q[0],q[3];\ncx q[1],q[2];\nrz(14.466582) q[2];\ncx q[1],q[2];\ncx q[1],q[3];\nrz(14.447105) q[3];\ncx q[1],q[3];\ncx q[2],q[3];\nrz(14.459374) q[3];\ncx q[2],q[3];\nrx(0.454000) q[0];\nrx(0.454000) q[1];\nrx(0.454000) q[2];\nrx(0.454000) q[3];\nmeasure q[0] -> c[0];\nmeasure q[1] -> c[1];\nmeasure q[2] -> c[2];\nmeasure q[3] -> c[3];",
      "references": [
        "qiskit-finance 01_portfolio_optimization.ipynb (Apache-2.0)",
        "qiskit-finance 02_portfolio_diversification.ipynb (Apache-2.0)",
        "portfolio_optimization_101 (Ledoit-Wolf, Max-Sharpe, Risk Parity, Robust MV, Rolling Backtest)",
        "dwave-portfolio-optimization (Apache-2.0, multi-period rebalancing & static CSV)"
      ]
    },
    "derivatives_call": {
      "module": "derivatives_exotic_pricing",
      "instrument": "european_call",
      "title": "European Call Option Pricing (QAE vs. Black-Scholes & MC)",
      "reference_notebook": "03_european_call_option_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.16228,
      "discounted_value": 0.16139,
      "monte_carlo_payoff": 0.16949,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 0.1697,
        "delta": 0.69528,
        "gamma": 1.3221,
        "vega": 0.00232,
        "theta": -0.00133,
        "rho": 0.00134
      },
      "mlqae": {
        "true_prob": 0.17689,
        "estimate": 0.18149,
        "abs_error": 0.0046,
        "ci_95": [
          0.17866,
          0.18433
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 15,
            "shots": 100,
            "empirical_prob": 0.15,
            "exact_prob": 0.1769
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 96,
            "shots": 100,
            "empirical_prob": 0.96,
            "exact_prob": 0.9296
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 60,
            "shots": 100,
            "empirical_prob": 0.6,
            "exact_prob": 0.6815
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 49,
            "shots": 100,
            "empirical_prob": 0.49,
            "exact_prob": 0.4798
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 87,
            "shots": 100,
            "empirical_prob": 0.87,
            "exact_prob": 0.7913
          }
        ],
        "estimate_payoff": 0.16649,
        "ci_95_payoff": [
          0.1639,
          0.1691
        ]
      },
      "payoff_curve": [
        {
          "x": 1.209,
          "y": 0.0
        },
        {
          "x": 1.438,
          "y": 0.0
        },
        {
          "x": 1.667,
          "y": 0.0
        },
        {
          "x": 1.896,
          "y": 0.0004
        },
        {
          "x": 2.126,
          "y": 0.2296
        },
        {
          "x": 2.355,
          "y": 0.4589
        },
        {
          "x": 2.584,
          "y": 0.6881
        },
        {
          "x": 2.813,
          "y": 0.9174
        }
      ],
      "distribution": [
        {
          "x": 1.209,
          "p": 0.0005
        },
        {
          "x": 1.438,
          "p": 0.0229
        },
        {
          "x": 1.667,
          "p": 0.1668
        },
        {
          "x": 1.896,
          "p": 0.3398
        },
        {
          "x": 2.126,
          "p": 0.2894
        },
        {
          "x": 2.355,
          "p": 0.1331
        },
        {
          "x": 2.584,
          "p": 0.0392
        },
        {
          "x": 2.813,
          "p": 0.0083
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "strike": 1.896,
        "spot": 2.0,
        "exact_delta_grid": 0.8098
      },
      "qasm": null,
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_put": {
      "module": "derivatives_exotic_pricing",
      "instrument": "european_put",
      "title": "European Put Option Pricing (QAE vs. Black-Scholes)",
      "reference_notebook": "04_european_put_option_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.17088,
      "discounted_value": 0.16995,
      "monte_carlo_payoff": 0.17717,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 0.17521,
        "delta": -0.63825,
        "gamma": 1.415,
        "vega": 0.00248,
        "theta": -0.00104,
        "rho": -0.00159
      },
      "mlqae": {
        "true_prob": 0.18627,
        "estimate": 0.18392,
        "abs_error": 0.00235,
        "ci_95": [
          0.18097,
          0.18687
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 15,
            "shots": 100,
            "empirical_prob": 0.15,
            "exact_prob": 0.1863
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 97,
            "shots": 100,
            "empirical_prob": 0.97,
            "exact_prob": 0.9471
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 54,
            "shots": 100,
            "empirical_prob": 0.54,
            "exact_prob": 0.6236
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 50,
            "shots": 100,
            "empirical_prob": 0.5,
            "exact_prob": 0.5888
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 90,
            "shots": 100,
            "empirical_prob": 0.9,
            "exact_prob": 0.9301
          }
        ],
        "estimate_payoff": 0.16873,
        "ci_95_payoff": [
          0.16602,
          0.17143
        ]
      },
      "payoff_curve": [
        {
          "x": 1.209,
          "y": 0.9174
        },
        {
          "x": 1.438,
          "y": 0.6881
        },
        {
          "x": 1.667,
          "y": 0.4589
        },
        {
          "x": 1.896,
          "y": 0.2296
        },
        {
          "x": 2.126,
          "y": 0.0004
        },
        {
          "x": 2.355,
          "y": 0.0
        },
        {
          "x": 2.584,
          "y": 0.0
        },
        {
          "x": 2.813,
          "y": 0.0
        }
      ],
      "distribution": [
        {
          "x": 1.209,
          "p": 0.0005
        },
        {
          "x": 1.438,
          "p": 0.0229
        },
        {
          "x": 1.667,
          "p": 0.1668
        },
        {
          "x": 1.896,
          "p": 0.3398
        },
        {
          "x": 2.126,
          "p": 0.2894
        },
        {
          "x": 2.355,
          "p": 0.1331
        },
        {
          "x": 2.584,
          "p": 0.0392
        },
        {
          "x": 2.813,
          "p": 0.0083
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "exact_delta_grid": -0.8193,
        "put_call_parity_gap": 3e-06
      },
      "qasm": null,
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_bull": {
      "module": "derivatives_exotic_pricing",
      "instrument": "bull_spread",
      "title": "Bull Call Spread Pricing (2-Comparator Piecewise Linear Payoff)",
      "reference_notebook": "05_bull_spread_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.56947,
      "discounted_value": 0.56636,
      "monte_carlo_payoff": 0.5683,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 0.56689,
        "delta": 0.96148,
        "gamma": -0.23236,
        "vega": -0.00041,
        "theta": 2e-05,
        "rho": 0.00149
      },
      "mlqae": {
        "true_prob": 0.49692,
        "estimate": 0.49882,
        "abs_error": 0.0019,
        "ci_95": [
          0.49395,
          0.50369
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 53,
            "shots": 100,
            "empirical_prob": 0.53,
            "exact_prob": 0.4969
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 42,
            "shots": 100,
            "empirical_prob": 0.42,
            "exact_prob": 0.5092
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 57,
            "shots": 100,
            "empirical_prob": 0.57,
            "exact_prob": 0.4846
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 48,
            "shots": 100,
            "empirical_prob": 0.48,
            "exact_prob": 0.4723
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 44,
            "shots": 100,
            "empirical_prob": 0.44,
            "exact_prob": 0.4477
          }
        ],
        "estimate_payoff": 0.57165,
        "ci_95_payoff": [
          0.56607,
          0.57723
        ]
      },
      "payoff_curve": [
        {
          "x": 1.209,
          "y": 0.0
        },
        {
          "x": 1.438,
          "y": 0.0
        },
        {
          "x": 1.667,
          "y": 0.2291
        },
        {
          "x": 1.896,
          "y": 0.4584
        },
        {
          "x": 2.126,
          "y": 0.6876
        },
        {
          "x": 2.355,
          "y": 0.9169
        },
        {
          "x": 2.584,
          "y": 1.146
        },
        {
          "x": 2.813,
          "y": 1.146
        }
      ],
      "distribution": [
        {
          "x": 1.209,
          "p": 0.0005
        },
        {
          "x": 1.438,
          "p": 0.0229
        },
        {
          "x": 1.667,
          "p": 0.1668
        },
        {
          "x": 1.896,
          "p": 0.3398
        },
        {
          "x": 2.126,
          "p": 0.2894
        },
        {
          "x": 2.355,
          "p": 0.1331
        },
        {
          "x": 2.584,
          "p": 0.0392
        },
        {
          "x": 2.813,
          "p": 0.0083
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "k1": 1.438,
        "k2": 2.584,
        "exact_delta_grid": 0.9291
      },
      "qasm": null,
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_basket": {
      "module": "derivatives_exotic_pricing",
      "instrument": "basket",
      "title": "2-Asset Correlated Basket Option Pricing (WeightedAdder + QAE)",
      "reference_notebook": "06_basket_option_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.46993,
      "discounted_value": 0.46736,
      "monte_carlo_payoff": 0.53888,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 0.53594,
        "delta": 0.0,
        "gamma": 0.0,
        "vega": 0.0,
        "theta": 0.0,
        "rho": 0.0
      },
      "mlqae": {
        "true_prob": 0.22096,
        "estimate": 0.2218,
        "abs_error": 0.00084,
        "ci_95": [
          0.21844,
          0.22515
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 19,
            "shots": 100,
            "empirical_prob": 0.19,
            "exact_prob": 0.221
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 100,
            "shots": 100,
            "empirical_prob": 1.0,
            "exact_prob": 0.9895
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 50,
            "shots": 100,
            "empirical_prob": 0.5,
            "exact_prob": 0.4099
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 86,
            "shots": 100,
            "empirical_prob": 0.86,
            "exact_prob": 0.908
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 73,
            "shots": 100,
            "empirical_prob": 0.73,
            "exact_prob": 0.7988
          }
        ],
        "estimate_payoff": 0.47171,
        "ci_95_payoff": [
          0.46457,
          0.47884
        ]
      },
      "payoff_curve": [
        {
          "x": 2.417,
          "y": 0.0
        },
        {
          "x": 2.709,
          "y": 0.0
        },
        {
          "x": 3.001,
          "y": 0.0
        },
        {
          "x": 3.293,
          "y": 0.0
        },
        {
          "x": 3.584,
          "y": 0.0843
        },
        {
          "x": 3.876,
          "y": 0.3761
        },
        {
          "x": 4.168,
          "y": 0.6679
        },
        {
          "x": 4.46,
          "y": 0.9596
        },
        {
          "x": 4.751,
          "y": 1.2514
        },
        {
          "x": 5.043,
          "y": 1.5432
        },
        {
          "x": 5.335,
          "y": 1.835
        },
        {
          "x": 5.627,
          "y": 2.1267
        }
      ],
      "distribution": [
        {
          "x": 1.209,
          "p": 0.0011
        },
        {
          "x": 1.744,
          "p": 0.5718
        },
        {
          "x": 2.278,
          "p": 0.408
        },
        {
          "x": 2.813,
          "p": 0.0191
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "basket_strike": 3.5,
        "correlation_rho": 0.35,
        "weighted_adder_qubits": 8,
        "heatmap": [
          [
            0.0,
            0.0,
            0.0,
            0.522
          ],
          [
            0.0,
            0.0,
            0.522,
            1.057
          ],
          [
            0.0,
            0.522,
            1.057,
            1.592
          ],
          [
            0.522,
            1.057,
            1.592,
            2.127
          ]
        ],
        "axis_labels": [
          1.21,
          1.74,
          2.28,
          2.81
        ]
      },
      "qasm": null,
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_asian": {
      "module": "derivatives_exotic_pricing",
      "instrument": "asian_barrier",
      "title": "Asian Barrier Spread Pricing (2-Step Sum Convention, Qiskit 07)",
      "reference_notebook": "07_asian_barrier_spread_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.69338,
      "discounted_value": 0.68959,
      "monte_carlo_payoff": 0.79414,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 0.7898,
        "delta": 0.0,
        "gamma": 0.0,
        "vega": 0.0,
        "theta": 0.0,
        "rho": 0.0
      },
      "mlqae": {
        "true_prob": 0.69338,
        "estimate": 0.69105,
        "abs_error": 0.00233,
        "ci_95": [
          0.68691,
          0.69519
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 67,
            "shots": 100,
            "empirical_prob": 0.67,
            "exact_prob": 0.6934
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 4,
            "shots": 100,
            "empirical_prob": 0.04,
            "exact_prob": 0.0356
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 95,
            "shots": 100,
            "empirical_prob": 0.95,
            "exact_prob": 0.9576
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 36,
            "shots": 100,
            "empirical_prob": 0.36,
            "exact_prob": 0.2905
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 70,
            "shots": 100,
            "empirical_prob": 0.7,
            "exact_prob": 0.7254
          }
        ],
        "estimate_payoff": 0.69105,
        "ci_95_payoff": [
          0.68691,
          0.69519
        ]
      },
      "payoff_curve": [
        {
          "x": 2.417,
          "y": 0.0
        },
        {
          "x": 2.709,
          "y": 0.0
        },
        {
          "x": 3.001,
          "y": 0.0008
        },
        {
          "x": 3.293,
          "y": 0.2925
        },
        {
          "x": 3.584,
          "y": 0.5843
        },
        {
          "x": 3.876,
          "y": 0.8761
        },
        {
          "x": 4.168,
          "y": 1.0
        },
        {
          "x": 4.46,
          "y": 1.0
        },
        {
          "x": 4.751,
          "y": 1.0
        },
        {
          "x": 5.043,
          "y": 0.0
        },
        {
          "x": 5.335,
          "y": 0.0
        },
        {
          "x": 5.627,
          "y": 0.0
        }
      ],
      "distribution": [
        {
          "x": 1.209,
          "p": 0.0
        },
        {
          "x": 1.744,
          "p": 0.5523
        },
        {
          "x": 2.278,
          "p": 0.4465
        },
        {
          "x": 2.813,
          "p": 0.0012
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "k1_sum": 3.0,
        "k2_sum": 4.0,
        "barrier": 2.5,
        "knockout_prob": 0.0266,
        "heatmap": [
          [
            0.0,
            0.0,
            0.487,
            0.0
          ],
          [
            0.0,
            0.487,
            1.0,
            0.0
          ],
          [
            0.487,
            1.0,
            1.0,
            0.0
          ],
          [
            0.0,
            0.0,
            0.0,
            0.0
          ]
        ],
        "axis_labels": [
          1.21,
          1.74,
          2.28,
          2.81
        ]
      },
      "qasm": null,
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_fixed_income": {
      "module": "derivatives_exotic_pricing",
      "instrument": "fixed_income",
      "title": "Fixed-Income Asset Pricing (1st-Order Taylor QAE vs. Exact DCF)",
      "reference_notebook": "08_fixed_income_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 2.19423,
      "discounted_value": 2.19423,
      "monte_carlo_payoff": 2.37618,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 2.37618,
        "delta": 0.0,
        "gamma": 0.0,
        "vega": 0.0,
        "theta": 0.0,
        "rho": 0.0
      },
      "mlqae": {
        "true_prob": 0.25392,
        "estimate": 0.2498,
        "abs_error": 0.00411,
        "ci_95": [
          0.24611,
          0.25349
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 22,
            "shots": 100,
            "empirical_prob": 0.22,
            "exact_prob": 0.2539
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 100,
            "shots": 100,
            "empirical_prob": 1.0,
            "exact_prob": 0.9998
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 25,
            "shots": 100,
            "empirical_prob": 0.25,
            "exact_prob": 0.2307
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 100,
            "shots": 100,
            "empirical_prob": 1.0,
            "exact_prob": 0.9984
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 25,
            "shots": 100,
            "empirical_prob": 0.25,
            "exact_prob": 0.1868
          }
        ],
        "estimate_payoff": 2.18978,
        "ci_95_payoff": [
          2.1858,
          2.19377
        ]
      },
      "payoff_curve": [
        {
          "x": 0.0,
          "y": 2.5944
        },
        {
          "x": 0.04,
          "y": 2.5559
        },
        {
          "x": 0.08,
          "y": 2.5203
        },
        {
          "x": 0.12,
          "y": 2.4872
        }
      ],
      "distribution": [
        {
          "x": 0.0,
          "p": 0.1552
        },
        {
          "x": 0.04,
          "p": 0.2316
        },
        {
          "x": 0.08,
          "p": 0.2944
        },
        {
          "x": 0.12,
          "p": 0.3189
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "cash_flows": [
          1.0,
          2.0
        ],
        "taylor_linear_value": 2.1942,
        "exact_dcf_value": 2.3762,
        "taylor_approx_gap": 0.182
      },
      "qasm": null,
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_qgan": {
      "module": "derivatives_exotic_pricing",
      "instrument": "qgan_call",
      "title": "qGAN Option Pricing (Exact Trained 3-Qubit Generator, Qiskit 10)",
      "reference_notebook": "10_qgan_option_pricing.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.98053,
      "discounted_value": 0.98053,
      "monte_carlo_payoff": 1.06637,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 1.06637,
        "delta": 0.0,
        "gamma": 0.0,
        "vega": 0.0,
        "theta": 0.0,
        "rho": 0.0
      },
      "mlqae": {
        "true_prob": 0.19611,
        "estimate": 0.19438,
        "abs_error": 0.00172,
        "ci_95": [
          0.19131,
          0.19745
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 16,
            "shots": 100,
            "empirical_prob": 0.16,
            "exact_prob": 0.1961
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 98,
            "shots": 100,
            "empirical_prob": 0.98,
            "exact_prob": 0.9626
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 47,
            "shots": 100,
            "empirical_prob": 0.47,
            "exact_prob": 0.5622
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 63,
            "shots": 100,
            "empirical_prob": 0.63,
            "exact_prob": 0.6964
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 99,
            "shots": 100,
            "empirical_prob": 0.99,
            "exact_prob": 0.997
          }
        ],
        "estimate_payoff": 0.9719,
        "ci_95_payoff": [
          0.95655,
          0.98725
        ]
      },
      "payoff_curve": [
        {
          "x": 0.0,
          "y": 0.0
        },
        {
          "x": 1.0,
          "y": 0.0
        },
        {
          "x": 2.0,
          "y": 0.0
        },
        {
          "x": 3.0,
          "y": 1.0
        },
        {
          "x": 4.0,
          "y": 2.0
        },
        {
          "x": 5.0,
          "y": 3.0
        },
        {
          "x": 6.0,
          "y": 4.0
        },
        {
          "x": 7.0,
          "y": 5.0
        }
      ],
      "distribution": [
        {
          "x": 0.0,
          "p": 0.0735,
          "target_p": 0.0545
        },
        {
          "x": 1.0,
          "p": 0.2913,
          "target_p": 0.273
        },
        {
          "x": 2.0,
          "p": 0.2195,
          "target_p": 0.225
        },
        {
          "x": 3.0,
          "p": 0.1866,
          "target_p": 0.1575
        },
        {
          "x": 4.0,
          "p": 0.0382,
          "target_p": 0.1078
        },
        {
          "x": 5.0,
          "p": 0.0885,
          "target_p": 0.0797
        },
        {
          "x": 6.0,
          "p": 0.06,
          "target_p": 0.0585
        },
        {
          "x": 7.0,
          "p": 0.0424,
          "target_p": 0.044
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "g_params": [
          0.29399714,
          0.38853322,
          0.9557694,
          0.07245791,
          6.02626428,
          0.13537225
        ],
        "target_expected_payoff": 1.0664,
        "qgan_kl_divergence": 0.04848
      },
      "qasm": "OPENQASM 2.0;\ninclude \"qelib1.inc\";\nqreg q[3];\ncreg c[3];\nry(0.293997) q[0];\nry(0.388533) q[1];\nry(0.955769) q[2];\ncz q[0],q[1];\ncz q[1],q[2];\ncz q[2],q[0];\nry(0.072458) q[0];\nry(6.026264) q[1];\nry(0.135372) q[2];\nmeasure q[0] -> c[0];\nmeasure q[1] -> c[1];\nmeasure q[2] -> c[2];",
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "derivatives_bernoulli": {
      "module": "derivatives_exotic_pricing",
      "instrument": "bernoulli_ae",
      "title": "Bernoulli Amplitude Estimation (Canonical / IAE / MLQAE / FAE)",
      "reference_notebook": "00_amplitude_estimation.ipynb",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (100 shots/power)",
      "exact_expected_payoff": 0.2,
      "discounted_value": 0.2,
      "monte_carlo_payoff": 0.20055,
      "monte_carlo_samples": 40000,
      "black_scholes": {
        "price": 0.2,
        "delta": 1.0,
        "gamma": 0.0,
        "vega": 0.0,
        "theta": 0.0,
        "rho": 0.0
      },
      "mlqae": {
        "true_prob": 0.2,
        "estimate": 0.20253,
        "abs_error": 0.00253,
        "ci_95": [
          0.19941,
          0.20564
        ],
        "oracle_queries": 3500,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 17,
            "shots": 100,
            "empirical_prob": 0.17,
            "exact_prob": 0.2
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 99,
            "shots": 100,
            "empirical_prob": 0.99,
            "exact_prob": 0.968
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 45,
            "shots": 100,
            "empirical_prob": 0.45,
            "exact_prob": 0.5379
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 67,
            "shots": 100,
            "empirical_prob": 0.67,
            "exact_prob": 0.7361
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 99,
            "shots": 100,
            "empirical_prob": 0.99,
            "exact_prob": 0.9992
          }
        ]
      },
      "payoff_curve": [
        {
          "x": 0.0,
          "y": 0.0
        },
        {
          "x": 1.0,
          "y": 1.0
        }
      ],
      "distribution": [
        {
          "x": 0.0,
          "p": 0.8
        },
        {
          "x": 1.0,
          "p": 0.2
        }
      ],
      "convergence": [
        {
          "queries": 16,
          "classical_mc_err": 0.125,
          "qae_err": 0.09817
        },
        {
          "queries": 64,
          "classical_mc_err": 0.0625,
          "qae_err": 0.02454
        },
        {
          "queries": 256,
          "classical_mc_err": 0.03125,
          "qae_err": 0.00614
        },
        {
          "queries": 1024,
          "classical_mc_err": 0.01562,
          "qae_err": 0.00153
        },
        {
          "queries": 4096,
          "classical_mc_err": 0.00781,
          "qae_err": 0.00038
        },
        {
          "queries": 16384,
          "classical_mc_err": 0.00391,
          "qae_err": 0.0001
        }
      ],
      "extra": {
        "canonical_qae_grid": [
          {
            "grid_a": 0.0,
            "prob": 0.0452
          },
          {
            "grid_a": 0.1464,
            "prob": 0.9065
          },
          {
            "grid_a": 0.5,
            "prob": 0.0502
          },
          {
            "grid_a": 0.8536,
            "prob": 0.0151
          },
          {
            "grid_a": 1.0,
            "prob": 0.0113
          },
          {
            "grid_a": 0.8536,
            "prob": 0.0151
          },
          {
            "grid_a": 0.5,
            "prob": 0.0502
          },
          {
            "grid_a": 0.1464,
            "prob": 0.9065
          }
        ],
        "canonical_qae_estimate": 0.1464,
        "fae_estimate": 0.20253,
        "iae_estimate": 0.20126
      },
      "qasm": "OPENQASM 2.0;\ninclude \"qelib1.inc\";\nqreg q[1];\ncreg c[1];\nry(0.927295) q[0];\nry(1.854590) q[0];\nry(1.854590) q[0];\nmeasure q[0] -> c[0];",
      "theory_note": "Theoretical O(1/\u03b5) QAE query advantage assumes coherent fault-tolerant Grover oracle access; NISQ runs incur state-loading & error-mitigation overhead."
    },
    "risk_covid": {
      "module": "risk_var_cvar_stress",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "data_source": "Global Multi-Asset (portfolio_optimization_101 style) \u00d7 2020 COVID-19 Liquidity Crash (Stylized Shock)",
      "data_provenance": "BENCHMARK SYNTHETIC",
      "quantum_provenance": "QUANTUM (SIMULATED) \u00b7 Shot-based (120 shots/power)",
      "scenario": {
        "id": "2020_covid",
        "name": "2020 COVID-19 Liquidity Crash (Stylized Shock)",
        "provenance": "BENCHMARK SYNTHETIC",
        "mu_shift_ann": -0.26,
        "vol_mult": 2.85,
        "df": 3.2,
        "shock_events": [
          -0.052,
          -0.095,
          -0.12,
          0.094,
          -0.045,
          0.062
        ]
      },
      "portfolio_value": 1000000.0,
      "horizon_days": 10,
      "confidence": 0.99,
      "metrics": {
        "expected_loss": 4214.0,
        "loss_std": 59458.0,
        "var_95_hist": 92474.0,
        "cvar_95_hist": 153696.0,
        "var_95_gauss": 102014.0,
        "var_99_hist": 201825.0,
        "cvar_99_hist": 282258.0,
        "var_99_gauss": 142535.0,
        "selected_var": 201825.0,
        "selected_cvar": 282258.0,
        "selected_var_gauss": 142535.0,
        "fat_tail_gap_pct": 41.6,
        "gauss_violations": 19,
        "expected_violations": 10.0,
        "excess_kurtosis": 7.82
      },
      "mlqae_tail": {
        "true_prob": 0.01,
        "estimate": 0.01058,
        "abs_error": 0.00058,
        "ci_95": [
          0.0104,
          0.01075
        ],
        "oracle_queries": 4200,
        "schedule": [
          {
            "power": 0,
            "rotations": 1,
            "hits": 2,
            "shots": 120,
            "empirical_prob": 0.0167,
            "exact_prob": 0.01
          },
          {
            "power": 1,
            "rotations": 3,
            "hits": 10,
            "shots": 120,
            "empirical_prob": 0.0833,
            "exact_prob": 0.0876
          },
          {
            "power": 2,
            "rotations": 5,
            "hits": 33,
            "shots": 120,
            "empirical_prob": 0.275,
            "exact_prob": 0.2306
          },
          {
            "power": 4,
            "rotations": 9,
            "hits": 71,
            "shots": 120,
            "empirical_prob": 0.5917,
            "exact_prob": 0.6151
          },
          {
            "power": 8,
            "rotations": 17,
            "hits": 115,
            "shots": 120,
            "empirical_prob": 0.9583,
            "exact_prob": 0.9827
          }
        ]
      },
      "histogram": [
        {
          "bin_start": -294057.0,
          "bin_end": -263887.0,
          "mid": -278972.0,
          "count": 1,
          "prob": 0.001,
          "is_tail": false
        },
        {
          "bin_start": -263887.0,
          "bin_end": -233716.0,
          "mid": -248801.0,
          "count": 0,
          "prob": 0.0,
          "is_tail": false
        },
        {
          "bin_start": -233716.0,
          "bin_end": -203546.0,
          "mid": -218631.0,
          "count": 2,
          "prob": 0.002,
          "is_tail": false
        },
        {
          "bin_start": -203546.0,
          "bin_end": -173375.0,
          "mid": -188460.0,
          "count": 3,
          "prob": 0.003,
          "is_tail": false
        },
        {
          "bin_start": -173375.0,
          "bin_end": -143204.0,
          "mid": -158290.0,
          "count": 6,
          "prob": 0.006,
          "is_tail": false
        },
        {
          "bin_start": -143204.0,
          "bin_end": -113034.0,
          "mid": -128119.0,
          "count": 9,
          "prob": 0.009,
          "is_tail": false
        },
        {
          "bin_start": -113034.0,
          "bin_end": -82863.0,
          "mid": -97949.0,
          "count": 30,
          "prob": 0.03,
          "is_tail": false
        },
        {
          "bin_start": -82863.0,
          "bin_end": -52693.0,
          "mid": -67778.0,
          "count": 62,
          "prob": 0.062,
          "is_tail": false
        },
        {
          "bin_start": -52693.0,
          "bin_end": -22522.0,
          "mid": -37608.0,
          "count": 151,
          "prob": 0.151,
          "is_tail": false
        },
        {
          "bin_start": -22522.0,
          "bin_end": 7648.0,
          "mid": -7437.0,
          "count": 279,
          "prob": 0.279,
          "is_tail": false
        },
        {
          "bin_start": 7648.0,
          "bin_end": 37819.0,
          "mid": 22733.0,
          "count": 242,
          "prob": 0.242,
          "is_tail": false
        },
        {
          "bin_start": 37819.0,
          "bin_end": 67989.0,
          "mid": 52904.0,
          "count": 125,
          "prob": 0.125,
          "is_tail": false
        },
        {
          "bin_start": 67989.0,
          "bin_end": 98160.0,
          "mid": 83074.0,
          "count": 48,
          "prob": 0.048,
          "is_tail": false
        },
        {
          "bin_start": 98160.0,
          "bin_end": 128330.0,
          "mid": 113245.0,
          "count": 19,
          "prob": 0.019,
          "is_tail": false
        },
        {
          "bin_start": 128330.0,
          "bin_end": 158501.0,
          "mid": 143415.0,
          "count": 9,
          "prob": 0.009,
          "is_tail": false
        },
        {
          "bin_start": 158501.0,
          "bin_end": 188671.0,
          "mid": 173586.0,
          "count": 2,
          "prob": 0.002,
          "is_tail": false
        },
        {
          "bin_start": 188671.0,
          "bin_end": 218842.0,
          "mid": 203756.0,
          "count": 4,
          "prob": 0.004,
          "is_tail": true
        },
        {
          "bin_start": 218842.0,
          "bin_end": 249012.0,
          "mid": 233927.0,
          "count": 3,
          "prob": 0.003,
          "is_tail": true
        },
        {
          "bin_start": 249012.0,
          "bin_end": 279183.0,
          "mid": 264097.0,
          "count": 2,
          "prob": 0.002,
          "is_tail": true
        },
        {
          "bin_start": 279183.0,
          "bin_end": 309353.0,
          "mid": 294268.0,
          "count": 0,
          "prob": 0.0,
          "is_tail": true
        },
        {
          "bin_start": 309353.0,
          "bin_end": 339524.0,
          "mid": 324438.0,
          "count": 0,
          "prob": 0.0,
          "is_tail": true
        },
        {
          "bin_start": 339524.0,
          "bin_end": 369694.0,
          "mid": 354609.0,
          "count": 1,
          "prob": 0.001,
          "is_tail": true
        },
        {
          "bin_start": 369694.0,
          "bin_end": 399865.0,
          "mid": 384779.0,
          "count": 1,
          "prob": 0.001,
          "is_tail": true
        },
        {
          "bin_start": 399865.0,
          "bin_end": 430035.0,
          "mid": 414950.0,
          "count": 1,
          "prob": 0.001,
          "is_tail": true
        }
      ],
      "shock_path": [
        {
          "step": 1,
          "return_pct": -5.2,
          "equity": 948000.0
        },
        {
          "step": 2,
          "return_pct": -9.5,
          "equity": 857940.0
        },
        {
          "step": 3,
          "return_pct": -12.0,
          "equity": 754987.0
        },
        {
          "step": 4,
          "return_pct": 9.4,
          "equity": 825956.0
        },
        {
          "step": 5,
          "return_pct": -4.5,
          "equity": 788788.0
        },
        {
          "step": 6,
          "return_pct": 6.2,
          "equity": 837693.0
        }
      ],
      "complexity": {
        "epsilon": 0.005,
        "classical_mc_queries": 1521,
        "qae_queries": 629,
        "ratio": 2.4
      }
    },
    "credit_default": {
      "module": "credit_scoring_loan_pricing",
      "backend_mode": "FASTAPI SCIENTIFIC BACKEND",
      "browser_fallback": false,
      "scoring_data_provenance": "BENCHMARK SYNTHETIC",
      "features": [
        "dti",
        "utilization",
        "late_payments",
        "ltv"
      ],
      "dataset_stats": {
        "n_train": 58,
        "n_test": 26,
        "default_rate": 0.286
      },
      "threshold": 0.5,
      "models": [
        {
          "name": "4-Qubit ZZ-QSVM",
          "provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
          "roc_auc": 0.8647,
          "pr_auc": 0.8175,
          "f1": 0.7273,
          "accuracy": 0.8846,
          "precision": 1.0,
          "recall": 0.5714,
          "fpr": 0.0,
          "brier": 0.1258,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 4,
            "fp": 0,
            "tn": 19,
            "fn": 3
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.143
            },
            {
              "fpr": 0.0,
              "tpr": 0.571
            },
            {
              "fpr": 0.053,
              "tpr": 0.571
            },
            {
              "fpr": 0.053,
              "tpr": 0.714
            },
            {
              "fpr": 0.316,
              "tpr": 0.714
            },
            {
              "fpr": 0.316,
              "tpr": 0.857
            },
            {
              "fpr": 0.579,
              "tpr": 0.857
            },
            {
              "fpr": 0.579,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Logistic Regression",
          "provenance": "CLASSICAL",
          "roc_auc": 1.0,
          "pr_auc": 1.0,
          "f1": 1.0,
          "accuracy": 1.0,
          "precision": 1.0,
          "recall": 1.0,
          "fpr": 0.0,
          "brier": 0.0028,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 7,
            "fp": 0,
            "tn": 19,
            "fn": 0
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.143
            },
            {
              "fpr": 0.0,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Classical RBF-SVM",
          "provenance": "CLASSICAL",
          "roc_auc": 1.0,
          "pr_auc": 1.0,
          "f1": 1.0,
          "accuracy": 1.0,
          "precision": 1.0,
          "recall": 1.0,
          "fpr": 0.0,
          "brier": 0.0059,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 7,
            "fp": 0,
            "tn": 19,
            "fn": 0
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.143
            },
            {
              "fpr": 0.0,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Random Forest",
          "provenance": "CLASSICAL",
          "roc_auc": 1.0,
          "pr_auc": 1.0,
          "f1": 0.9231,
          "accuracy": 0.9615,
          "precision": 1.0,
          "recall": 0.8571,
          "fpr": 0.0,
          "brier": 0.0227,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 6,
            "fp": 0,
            "tn": 19,
            "fn": 1
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.286
            },
            {
              "fpr": 0.0,
              "tpr": 0.429
            },
            {
              "fpr": 0.0,
              "tpr": 0.714
            },
            {
              "fpr": 0.0,
              "tpr": 1.0
            },
            {
              "fpr": 0.211,
              "tpr": 1.0
            },
            {
              "fpr": 0.368,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        }
      ],
      "gci_credit_risk": {
        "n_z": 2,
        "z_max": 2.0,
        "alpha": 0.05,
        "p_zeros": [
          0.15,
          0.25
        ],
        "rhos": [
          0.1,
          0.05
        ],
        "lgd": [
          1,
          2
        ],
        "slopes": [
          -0.21273,
          -0.16761
        ],
        "offsets": [
          0.7592,
          1.03437
        ],
        "expected_loss_linear_approx": 0.6409,
        "expected_loss_exact_gci": 0.6491,
        "expected_loss_mc": 0.6555,
        "var_level": 2.0,
        "var_mc": 2.0,
        "cdf_at_var": 0.9591,
        "cvar_level": 3.0,
        "mlqae_el": {
          "true_prob": 0.21362,
          "estimate": 0.21984,
          "abs_error": 0.00622,
          "ci_95": [
            0.21657,
            0.22311
          ],
          "oracle_queries": 3500,
          "schedule": [
            {
              "power": 0,
              "rotations": 1,
              "hits": 24,
              "shots": 100,
              "empirical_prob": 0.24,
              "exact_prob": 0.2136
            },
            {
              "power": 1,
              "rotations": 3,
              "hits": 99,
              "shots": 100,
              "empirical_prob": 0.99,
              "exact_prob": 0.9833
            },
            {
              "power": 2,
              "rotations": 5,
              "hits": 35,
              "shots": 100,
              "empirical_prob": 0.35,
              "exact_prob": 0.4539
            },
            {
              "power": 4,
              "rotations": 9,
              "hits": 90,
              "shots": 100,
              "empirical_prob": 0.9,
              "exact_prob": 0.8567
            },
            {
              "power": 8,
              "rotations": 17,
              "hits": 84,
              "shots": 100,
              "empirical_prob": 0.84,
              "exact_prob": 0.9046
            }
          ],
          "estimate_loss": 0.6595
        },
        "mlqae_cdf_at_var": {
          "true_prob": 0.95909,
          "estimate": 0.95943,
          "abs_error": 0.00034,
          "ci_95": [
            0.958,
            0.96086
          ],
          "oracle_queries": 1800,
          "schedule": [
            {
              "power": 0,
              "rotations": 1,
              "hits": 95,
              "shots": 100,
              "empirical_prob": 0.95,
              "exact_prob": 0.9591
            },
            {
              "power": 1,
              "rotations": 3,
              "hits": 66,
              "shots": 100,
              "empirical_prob": 0.66,
              "exact_prob": 0.6709
            },
            {
              "power": 2,
              "rotations": 5,
              "hits": 32,
              "shots": 100,
              "empirical_prob": 0.32,
              "exact_prob": 0.2754
            },
            {
              "power": 4,
              "rotations": 9,
              "hits": 7,
              "shots": 100,
              "empirical_prob": 0.07,
              "exact_prob": 0.0672
            }
          ]
        },
        "z_distribution": [
          {
            "z": -2.0,
            "prob": 0.0723
          },
          {
            "z": -0.667,
            "prob": 0.4277
          },
          {
            "z": 0.667,
            "prob": 0.4277
          },
          {
            "z": 2.0,
            "prob": 0.0723
          }
        ],
        "individual_defaults": [
          {
            "asset": "Loan_1",
            "p_zero": 0.15,
            "rho": 0.1,
            "lgd": 1,
            "p_eff": 0.1451
          },
          {
            "asset": "Loan_2",
            "p_zero": 0.25,
            "rho": 0.05,
            "lgd": 2,
            "p_eff": 0.2479
          }
        ],
        "loss_distribution": [
          {
            "loss": 0,
            "pdf_quantum_linear": 0.6479,
            "pdf_exact_gci": 0.6431,
            "cdf": 0.6479
          },
          {
            "loss": 1,
            "pdf_quantum_linear": 0.1042,
            "pdf_exact_gci": 0.1071,
            "cdf": 0.7521
          },
          {
            "loss": 2,
            "pdf_quantum_linear": 0.207,
            "pdf_exact_gci": 0.2073,
            "cdf": 0.9591
          },
          {
            "loss": 3,
            "pdf_quantum_linear": 0.0409,
            "pdf_exact_gci": 0.0425,
            "cdf": 1.0
          }
        ],
        "qasm": "OPENQASM 2.0;\ninclude \"qelib1.inc\";\nqreg q[4];\ncreg c[4];\nh q[0];\nh q[1];\nry(1.518400) q[2];\nry(2.068740) q[3];\ncry(-0.212730) q[0],q[2];\ncry(-0.167610) q[0],q[3];\nmeasure q[0] -> c[0];\nmeasure q[1] -> c[1];\nmeasure q[2] -> c[2];\nmeasure q[3] -> c[3];"
      },
      "loan_book_qubo": {
        "provenance_data": "BENCHMARK SYNTHETIC",
        "capital_cap": 10.5,
        "el_budget": 0.65,
        "loans": [
          {
            "id": "L1_SME",
            "margin": 0.068,
            "rwa": 3.5,
            "el": 0.24,
            "sector": "Manufacturing"
          },
          {
            "id": "L2_CORP",
            "margin": 0.044,
            "rwa": 2.8,
            "el": 0.09,
            "sector": "Tech"
          },
          {
            "id": "L3_MTG",
            "margin": 0.036,
            "rwa": 1.9,
            "el": 0.05,
            "sector": "RealEstate"
          },
          {
            "id": "L4_AUTO",
            "margin": 0.059,
            "rwa": 3.1,
            "el": 0.19,
            "sector": "Consumer"
          },
          {
            "id": "L5_AGRI",
            "margin": 0.052,
            "rwa": 2.7,
            "el": 0.16,
            "sector": "Agri"
          }
        ],
        "optimal_classical": {
          "bitstring": "11010",
          "selected": [
            "L1_SME",
            "L2_CORP",
            "L4_AUTO"
          ],
          "net_margin": 0.3361,
          "rwa": 9.4,
          "el": 0.52,
          "feasible": true,
          "score": 0.3361
        },
        "top_qubo_states": [
          {
            "bitstring": "11010",
            "selected": [
              "L1_SME",
              "L2_CORP",
              "L4_AUTO"
            ],
            "net_margin": 0.3361,
            "rwa": 9.4,
            "el": 0.52,
            "feasible": true,
            "score": 0.3361
          },
          {
            "bitstring": "10011",
            "selected": [
              "L1_SME",
              "L4_AUTO",
              "L5_AGRI"
            ],
            "net_margin": 0.3253,
            "rwa": 9.3,
            "el": 0.59,
            "feasible": true,
            "score": 0.3253
          },
          {
            "bitstring": "01111",
            "selected": [
              "L2_CORP",
              "L3_MTG",
              "L4_AUTO",
              "L5_AGRI"
            ],
            "net_margin": 0.3189,
            "rwa": 10.5,
            "el": 0.49,
            "feasible": true,
            "score": 0.3189
          },
          {
            "bitstring": "11001",
            "selected": [
              "L1_SME",
              "L2_CORP",
              "L5_AGRI"
            ],
            "net_margin": 0.3056,
            "rwa": 9.0,
            "el": 0.49,
            "feasible": true,
            "score": 0.3056
          },
          {
            "bitstring": "10110",
            "selected": [
              "L1_SME",
              "L3_MTG",
              "L4_AUTO"
            ],
            "net_margin": 0.2973,
            "rwa": 8.5,
            "el": 0.48,
            "feasible": true,
            "score": 0.2973
          },
          {
            "bitstring": "11100",
            "selected": [
              "L1_SME",
              "L2_CORP",
              "L3_MTG"
            ],
            "net_margin": 0.2776,
            "rwa": 8.2,
            "el": 0.38,
            "feasible": true,
            "score": 0.2776
          }
        ]
      },
      "references": [
        "qiskit-finance 09_credit_risk_analysis.ipynb (Apache-2.0)",
        "GaussianConditionalIndependenceModel (Woerner & Egger, arXiv:1806.06893)"
      ]
    }
  },
  "pennylane_benchmarks": {
    "linearly-separable": {
      "n_train": 52,
      "n_test": 28,
      "models": [
        {
          "name": "4Q ZZ-QSVM",
          "provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
          "roc_auc": 0.5765,
          "pr_auc": 0.5646,
          "f1": 0.5714,
          "accuracy": 0.5714,
          "precision": 0.5714,
          "recall": 0.5714,
          "fpr": 0.4286,
          "brier": 0.2692,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 8,
            "fp": 6,
            "tn": 8,
            "fn": 6
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.071,
              "tpr": 0.0
            },
            {
              "fpr": 0.071,
              "tpr": 0.143
            },
            {
              "fpr": 0.143,
              "tpr": 0.143
            },
            {
              "fpr": 0.143,
              "tpr": 0.214
            },
            {
              "fpr": 0.214,
              "tpr": 0.214
            },
            {
              "fpr": 0.214,
              "tpr": 0.286
            },
            {
              "fpr": 0.286,
              "tpr": 0.286
            },
            {
              "fpr": 0.286,
              "tpr": 0.357
            },
            {
              "fpr": 0.357,
              "tpr": 0.357
            },
            {
              "fpr": 0.357,
              "tpr": 0.429
            },
            {
              "fpr": 0.429,
              "tpr": 0.429
            },
            {
              "fpr": 0.429,
              "tpr": 0.571
            },
            {
              "fpr": 0.5,
              "tpr": 0.571
            },
            {
              "fpr": 0.5,
              "tpr": 0.643
            },
            {
              "fpr": 0.571,
              "tpr": 0.643
            },
            {
              "fpr": 0.571,
              "tpr": 0.857
            },
            {
              "fpr": 0.857,
              "tpr": 0.857
            },
            {
              "fpr": 0.857,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Logistic Regression",
          "provenance": "CLASSICAL",
          "roc_auc": 1.0,
          "pr_auc": 1.0,
          "f1": 1.0,
          "accuracy": 1.0,
          "precision": 1.0,
          "recall": 1.0,
          "fpr": 0.0,
          "brier": 0.0195,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 14,
            "fp": 0,
            "tn": 14,
            "fn": 0
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.071
            },
            {
              "fpr": 0.0,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Classical RBF-SVM",
          "provenance": "CLASSICAL",
          "roc_auc": 1.0,
          "pr_auc": 1.0,
          "f1": 1.0,
          "accuracy": 1.0,
          "precision": 1.0,
          "recall": 1.0,
          "fpr": 0.0,
          "brier": 0.0122,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 14,
            "fp": 0,
            "tn": 14,
            "fn": 0
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.071
            },
            {
              "fpr": 0.0,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        }
      ]
    },
    "hidden-manifold": {
      "n_train": 52,
      "n_test": 28,
      "models": [
        {
          "name": "4Q ZZ-QSVM",
          "provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
          "roc_auc": 0.1692,
          "pr_auc": 0.3948,
          "f1": 0.0833,
          "accuracy": 0.2143,
          "precision": 0.1111,
          "recall": 0.0667,
          "fpr": 0.6154,
          "brier": 0.2816,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 1,
            "fp": 8,
            "tn": 5,
            "fn": 14
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.077,
              "tpr": 0.0
            },
            {
              "fpr": 0.154,
              "tpr": 0.0
            },
            {
              "fpr": 0.154,
              "tpr": 0.067
            },
            {
              "fpr": 0.385,
              "tpr": 0.067
            },
            {
              "fpr": 0.615,
              "tpr": 0.067
            },
            {
              "fpr": 0.692,
              "tpr": 0.067
            },
            {
              "fpr": 0.692,
              "tpr": 0.2
            },
            {
              "fpr": 0.769,
              "tpr": 0.2
            },
            {
              "fpr": 0.769,
              "tpr": 0.267
            },
            {
              "fpr": 0.846,
              "tpr": 0.267
            },
            {
              "fpr": 0.846,
              "tpr": 0.533
            },
            {
              "fpr": 0.923,
              "tpr": 0.533
            },
            {
              "fpr": 0.923,
              "tpr": 0.733
            },
            {
              "fpr": 1.0,
              "tpr": 0.733
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Logistic Regression",
          "provenance": "CLASSICAL",
          "roc_auc": 0.6769,
          "pr_auc": 0.7318,
          "f1": 0.6897,
          "accuracy": 0.6786,
          "precision": 0.7143,
          "recall": 0.6667,
          "fpr": 0.3077,
          "brier": 0.2305,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 10,
            "fp": 4,
            "tn": 9,
            "fn": 5
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.067
            },
            {
              "fpr": 0.077,
              "tpr": 0.067
            },
            {
              "fpr": 0.077,
              "tpr": 0.333
            },
            {
              "fpr": 0.154,
              "tpr": 0.333
            },
            {
              "fpr": 0.154,
              "tpr": 0.667
            },
            {
              "fpr": 0.385,
              "tpr": 0.667
            },
            {
              "fpr": 0.385,
              "tpr": 0.8
            },
            {
              "fpr": 1.0,
              "tpr": 0.8
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Classical RBF-SVM",
          "provenance": "CLASSICAL",
          "roc_auc": 0.8205,
          "pr_auc": 0.8792,
          "f1": 0.7692,
          "accuracy": 0.7857,
          "precision": 0.9091,
          "recall": 0.6667,
          "fpr": 0.0769,
          "brier": 0.1812,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 10,
            "fp": 1,
            "tn": 12,
            "fn": 5
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.067
            },
            {
              "fpr": 0.0,
              "tpr": 0.4
            },
            {
              "fpr": 0.077,
              "tpr": 0.4
            },
            {
              "fpr": 0.077,
              "tpr": 0.733
            },
            {
              "fpr": 0.154,
              "tpr": 0.733
            },
            {
              "fpr": 0.154,
              "tpr": 0.8
            },
            {
              "fpr": 0.385,
              "tpr": 0.8
            },
            {
              "fpr": 0.385,
              "tpr": 0.867
            },
            {
              "fpr": 0.769,
              "tpr": 0.867
            },
            {
              "fpr": 0.769,
              "tpr": 0.933
            },
            {
              "fpr": 1.0,
              "tpr": 0.933
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        }
      ]
    },
    "two-curves": {
      "n_train": 52,
      "n_test": 28,
      "models": [
        {
          "name": "4Q ZZ-QSVM",
          "provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
          "roc_auc": 0.9089,
          "pr_auc": 0.9362,
          "f1": 0.8235,
          "accuracy": 0.7857,
          "precision": 0.7778,
          "recall": 0.875,
          "fpr": 0.3333,
          "brier": 0.149,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 14,
            "fp": 4,
            "tn": 8,
            "fn": 2
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.062
            },
            {
              "fpr": 0.0,
              "tpr": 0.688
            },
            {
              "fpr": 0.25,
              "tpr": 0.688
            },
            {
              "fpr": 0.25,
              "tpr": 0.812
            },
            {
              "fpr": 0.333,
              "tpr": 0.875
            },
            {
              "fpr": 0.333,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Logistic Regression",
          "provenance": "CLASSICAL",
          "roc_auc": 0.7656,
          "pr_auc": 0.8349,
          "f1": 0.64,
          "accuracy": 0.6786,
          "precision": 0.8889,
          "recall": 0.5,
          "fpr": 0.0833,
          "brier": 0.2142,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 8,
            "fp": 1,
            "tn": 11,
            "fn": 8
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.062
            },
            {
              "fpr": 0.0,
              "tpr": 0.25
            },
            {
              "fpr": 0.083,
              "tpr": 0.25
            },
            {
              "fpr": 0.083,
              "tpr": 0.562
            },
            {
              "fpr": 0.167,
              "tpr": 0.562
            },
            {
              "fpr": 0.167,
              "tpr": 0.688
            },
            {
              "fpr": 0.417,
              "tpr": 0.688
            },
            {
              "fpr": 0.417,
              "tpr": 0.75
            },
            {
              "fpr": 0.5,
              "tpr": 0.75
            },
            {
              "fpr": 0.5,
              "tpr": 0.812
            },
            {
              "fpr": 0.583,
              "tpr": 0.812
            },
            {
              "fpr": 0.583,
              "tpr": 0.875
            },
            {
              "fpr": 0.667,
              "tpr": 0.875
            },
            {
              "fpr": 0.667,
              "tpr": 0.938
            },
            {
              "fpr": 0.833,
              "tpr": 0.938
            },
            {
              "fpr": 0.833,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Classical RBF-SVM",
          "provenance": "CLASSICAL",
          "roc_auc": 1.0,
          "pr_auc": 1.0,
          "f1": 0.9697,
          "accuracy": 0.9643,
          "precision": 0.9412,
          "recall": 1.0,
          "fpr": 0.0833,
          "brier": 0.1959,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 16,
            "fp": 1,
            "tn": 11,
            "fn": 0
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.062
            },
            {
              "fpr": 0.0,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        }
      ]
    },
    "hyperplanes": {
      "n_train": 52,
      "n_test": 28,
      "models": [
        {
          "name": "4Q ZZ-QSVM",
          "provenance": "QUANTUM (SIMULATED) \u00b7 Statevector (noiseless)",
          "roc_auc": 0.7897,
          "pr_auc": 0.7351,
          "f1": 0.7333,
          "accuracy": 0.7143,
          "precision": 0.6471,
          "recall": 0.8462,
          "fpr": 0.4,
          "brier": 0.1877,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 11,
            "fp": 6,
            "tn": 9,
            "fn": 2
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.077
            },
            {
              "fpr": 0.0,
              "tpr": 0.154
            },
            {
              "fpr": 0.067,
              "tpr": 0.154
            },
            {
              "fpr": 0.067,
              "tpr": 0.231
            },
            {
              "fpr": 0.133,
              "tpr": 0.231
            },
            {
              "fpr": 0.133,
              "tpr": 0.308
            },
            {
              "fpr": 0.2,
              "tpr": 0.308
            },
            {
              "fpr": 0.2,
              "tpr": 0.692
            },
            {
              "fpr": 0.333,
              "tpr": 0.692
            },
            {
              "fpr": 0.333,
              "tpr": 0.846
            },
            {
              "fpr": 0.4,
              "tpr": 0.846
            },
            {
              "fpr": 0.4,
              "tpr": 0.923
            },
            {
              "fpr": 0.467,
              "tpr": 0.923
            },
            {
              "fpr": 0.467,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Logistic Regression",
          "provenance": "CLASSICAL",
          "roc_auc": 0.8,
          "pr_auc": 0.6644,
          "f1": 0.7586,
          "accuracy": 0.75,
          "precision": 0.6875,
          "recall": 0.8462,
          "fpr": 0.3333,
          "brier": 0.1693,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 11,
            "fp": 5,
            "tn": 10,
            "fn": 2
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.067,
              "tpr": 0.0
            },
            {
              "fpr": 0.133,
              "tpr": 0.0
            },
            {
              "fpr": 0.133,
              "tpr": 0.538
            },
            {
              "fpr": 0.2,
              "tpr": 0.538
            },
            {
              "fpr": 0.2,
              "tpr": 0.615
            },
            {
              "fpr": 0.267,
              "tpr": 0.615
            },
            {
              "fpr": 0.267,
              "tpr": 0.846
            },
            {
              "fpr": 0.333,
              "tpr": 0.846
            },
            {
              "fpr": 0.333,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        },
        {
          "name": "Classical RBF-SVM",
          "provenance": "CLASSICAL",
          "roc_auc": 0.9128,
          "pr_auc": 0.8842,
          "f1": 0.8667,
          "accuracy": 0.8571,
          "precision": 0.7647,
          "recall": 1.0,
          "fpr": 0.2667,
          "brier": 0.1042,
          "threshold_used": 0.5,
          "confusion_matrix": {
            "tp": 13,
            "fp": 4,
            "tn": 11,
            "fn": 0
          },
          "roc_curve": [
            {
              "fpr": 0.0,
              "tpr": 0.0
            },
            {
              "fpr": 0.0,
              "tpr": 0.077
            },
            {
              "fpr": 0.0,
              "tpr": 0.385
            },
            {
              "fpr": 0.133,
              "tpr": 0.385
            },
            {
              "fpr": 0.133,
              "tpr": 0.923
            },
            {
              "fpr": 0.2,
              "tpr": 0.923
            },
            {
              "fpr": 0.2,
              "tpr": 1.0
            },
            {
              "fpr": 1.0,
              "tpr": 1.0
            }
          ]
        }
      ]
    }
  }
};
