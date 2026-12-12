// Verified public archive items. Page counts refer to scanned leaves, including front matter.
const codeEditions = {
  "API 510": {
    "title": "API 510-2006",
    "year": "2006",
    "item": "gov.law.api.510.2006",
    "file": "api.510.2006.pdf",
    "pages": 68
  },
  "API 620": {
    "title": "API 620-2002",
    "year": "2002",
    "item": "gov.law.api.620.2002",
    "file": "api.620.2002.pdf",
    "pages": 194
  },
  "API 650": {
    "title": "API 650-2007",
    "year": "2007",
    "item": "gov.law.api.650.2007",
    "file": "api.650.2007.pdf",
    "pages": 449
  },
  "API 653": {
    "title": "API 653-2003",
    "year": "2003",
    "item": "gov.law.api.653.2003",
    "file": "api.653.2003.pdf",
    "pages": 114
  },
  "ASHRAE 15": {
    "title": "ASHRAE 15-1994",
    "year": "1994",
    "item": "gov.law.ashrae.15.1994",
    "file": "ashrae.15.1994.pdf",
    "pages": 32
  },
  "ASME B31.8S": {
    "title": "ASME B31.8S-2004",
    "year": "2004",
    "item": "gov.law.asme.b31.8s.2004",
    "file": "asme.b31.8s.2004.pdf",
    "pages": 72
  },
  "ASME BPVC Section I": {
    "title": "ASME BPVC Section I-2010",
    "year": "2010",
    "item": "gov.law.asme.bpvc.i.2010",
    "file": "asme.bpvc.i.2010.pdf",
    "pages": 341
  },
  "ASME BPVC Section IV": {
    "title": "ASME BPVC Section IV-2007",
    "year": "2007",
    "item": "gov.law.asme.bpvc.iv.2007",
    "file": "asme.bpvc.iv.2007.pdf",
    "pages": 299
  },
  "ASME BPVC Section V": {
    "title": "ASME BPVC Section V-2010",
    "year": "2010",
    "item": "gov.law.asme.bpvc.v.2010",
    "file": "asme.bpvc.v.2010.pdf",
    "pages": 710
  },
  "ASME BPVC Section VI": {
    "title": "ASME BPVC Section VI-2010",
    "year": "2010",
    "item": "gov.law.asme.bpvc.vi.2010",
    "file": "asme.bpvc.vi.2010.pdf",
    "pages": 122
  },
  "ASME BPVC Section VII": {
    "title": "ASME BPVC Section VII-2010",
    "year": "2010",
    "item": "gov.law.asme.bpvc.vii.2010",
    "file": "asme.bpvc.vii.2010.pdf",
    "pages": 164
  },
  "NFPA 13": {
    "title": "NFPA 13-2010",
    "year": "2010",
    "item": "gov.law.nfpa.13.2010",
    "file": "gov.law.nfpa.13.2010.pdf",
    "pages": 428
  },
  "NFPA 20": {
    "title": "NFPA 20-2016",
    "year": "2016",
    "item": "gov.law.nfpa.20.2016",
    "file": "gov.law.nfpa.20.2016.pdf",
    "pages": 175
  },
  "NFPA 25": {
    "title": "NFPA 25-2011",
    "year": "2011",
    "item": "gov.law.nfpa.25.2011",
    "file": "gov.law.nfpa.25.2011.pdf",
    "pages": 138
  },
  "NFPA 54": {
    "title": "NFPA 54-2006",
    "year": "2006",
    "item": "gov.law.nfpa.54.2006",
    "file": "nfpa.54.2006.pdf",
    "pages": 172
  },
  "NFPA 58": {
    "title": "NFPA 58-2001",
    "year": "2001",
    "item": "gov.law.nfpa.58.2001",
    "file": "nfpa.58.2001.pdf",
    "pages": 113
  },
  "NFPA 70E": {
    "title": "NFPA 70E-2015",
    "year": "2015",
    "item": "gov.law.nfpa.70E.2015",
    "file": "gov.law.nfpa.70E.2015.pdf",
    "pages": 109
  },
  "NFPA 70": {
    "title": "NFPA 70-2017",
    "year": "2017",
    "item": "gov.law.nfpa.nec.2017",
    "file": "gov.law.nfpa.nec.2017.pdf",
    "pages": 876
  },
  "API 1104": {
    "title": "API 1104-2005",
    "year": "2005",
    "item": "pub.cfr.api.standard.1104.2005",
    "file": "api.standard.1104.2005.pdf",
    "pages": 81
  },
  "ASME B16.5": {
    "title": "ASME B16.5-2020",
    "year": "2020",
    "item": "pub.cfr.asme.b16.05.2020",
    "file": "asme.b16.05.2020.pdf",
    "pages": 250
  },
  "ASME B16.9": {
    "title": "ASME B16.9-2007",
    "year": "2007",
    "item": "pub.cfr.asme.b16.09.2007",
    "file": "asme.b16.09.2007.pdf",
    "pages": 46
  },
  "ASME B16.11": {
    "title": "ASME B16.11-2016",
    "year": "2016",
    "item": "pub.cfr.asme.b16.11.2016",
    "file": "asme.b16.11.2016.pdf",
    "pages": 39
  },
  "ASME B16.25": {
    "title": "ASME B16.25-2012",
    "year": "2012",
    "item": "pub.cfr.asme.b16.25.2012",
    "file": "asme.b16.25.2012.pdf",
    "pages": 32
  },
  "ASME B16.34": {
    "title": "ASME B16.34-2017",
    "year": "2017",
    "item": "pub.cfr.asme.b16.34.2017",
    "file": "asme.b16.34.2017.pdf",
    "pages": 242
  },
  "ASME B31.1": {
    "title": "ASME B31.1-2016",
    "year": "2016",
    "item": "pub.cfr.asme.b31.01.2016",
    "file": "asme.b31.01.2016.pdf",
    "fullPdf": "https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.01.2016.pdf",
    "sizeMb": 326,
    "pages": 366
  },
  "ASME B31.3": {
    "title": "ASME B31.3-2020",
    "year": "2020",
    "item": "pub.cfr.asme.b31.03.2020",
    "file": "asme.b31.03.2020.pdf",
    "fullPdf": "https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.03.2020.pdf",
    "sizeMb": 437,
    "pages": 554
  },
  "ASME B31.4": {
    "title": "ASME B31.4-2016",
    "year": "2016",
    "item": "pub.cfr.asme.b31.04.2016",
    "file": "asme.b31.04.2016.pdf",
    "fullPdf": "https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.04.2016.pdf",
    "sizeMb": 158,
    "pages": 138
  },
  "ASME B31.5": {
    "title": "ASME B31.5-2016",
    "year": "2016",
    "item": "pub.cfr.asme.b31.05.2016",
    "file": "asme.b31.05.2016.pdf",
    "fullPdf": "https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.05.2016.pdf",
    "sizeMb": 92,
    "pages": 102
  },
  "ASME B31.8": {
    "title": "ASME B31.8-2016",
    "year": "2016",
    "item": "pub.cfr.asme.b31.08.2016",
    "file": "asme.b31.08.2016.pdf",
    "fullPdf": "https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.08.2016.pdf",
    "sizeMb": 246,
    "pages": 214
  },
  "ASME B31G": {
    "title": "ASME B31G-2012",
    "year": "2012",
    "item": "pub.cfr.asme.b31g.2012",
    "file": "asme.b31g.2012.pdf",
    "pages": 64
  },
  "ASME B36.10M": {
    "title": "ASME B36.10M-2015",
    "year": "2015",
    "item": "pub.cfr.asme.b36.10m.2015",
    "file": "asme.b36.10m.2015.pdf",
    "pages": 30
  },
  "ASME B36.19M": {
    "title": "ASME B36.19M-2004",
    "year": "2004",
    "item": "pub.cfr.asme.b36.19m.2004",
    "file": "asme.b36.19m.2004.pdf",
    "pages": 18
  },
  "ASME B31.9": {
    "title": "ASME B31.9-2014",
    "year": "2014",
    "item": "pub.cfr.asme.b31.09.2014",
    "file": "asme.b31.09.2014.pdf",
    "fullPdf": "https://law.resource.org/pub/us/cfr/ibr/inc/asme/asme.b31.09.2014.pdf",
    "sizeMb": 78,
    "pages": 88,
    "start": 13,
    "bookmarks": [
      [
        "Cover",
        1
      ],
      [
        "Contents",
        5
      ],
      [
        "Scope · §900",
        13
      ],
      [
        "Design · §901",
        21
      ]
    ]
  },
  "ASME BPVC Section IX": {
    "title": "ASME BPVC Section IX-2010",
    "year": "2010",
    "item": "gov.law.asme.bpvc.ix.2010",
    "file": "asme.bpvc.ix.2010.pdf",
    "pages": 357,
    "start": 7,
    "bookmarks": [
      [
        "Title page",
        3
      ],
      [
        "Contents",
        7
      ]
    ]
  },
  "NFPA 13-2025": {
    "title": "NFPA 13-2025",
    "year": "2025",
    "file": "nfpa.13.2025.pdf",
    "item": "pub.cfr.nfpa.13.2025",
    "pages": 592
  },
  "NFPA 54-2024": {
    "title": "NFPA 54-2024",
    "year": "2024",
    "file": "nfpa.54.2024.pdf",
    "item": "pub.cfr.nfpa.54.2024",
    "pages": 188
  },
  "NFPA 70E-2024": {
    "title": "NFPA 70E-2024",
    "year": "2024",
    "file": "nfpa.70e.2024.pdf",
    "item": "pub.cfr.nfpa.70e.2024",
    "pages": 122
  }
};
