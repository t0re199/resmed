from datetime import datetime
from pathlib import Path

import numpy as np

from resmed.core.edf import _parse_tal, read_edf
from tests.conftest import EdfWriter


def test_read_edf_roundtrip(tmp_path: Path, edf_writer: EdfWriter) -> None:
    p = tmp_path / "x_PLD.edf"
    data = np.arange(60, dtype=np.float64)
    edf_writer(p, datetime(2025, 7, 9, 21, 27, 45), {"Leak.2s": data}, 30)
    e = read_edf(p)
    assert e.start == datetime(2025, 7, 9, 21, 27, 45)
    assert e.n_records == 2 and e.duration == 120
    np.testing.assert_allclose(e.signals["Leak.2s"].data, data, atol=1e-4)
    assert e.signals["Leak.2s"].sample_rate == 0.5


def test_parse_tal() -> None:
    block = b"+0\x14\x14Recording starts\x14\x00+4935\x1513\x14Obstructive Apnea\x14\x00+1838\x14Hypopnea\x14\x00\x00"
    anns = [(a.onset, a.duration, a.text) for a in _parse_tal(block)]
    assert (4935.0, 13.0, "Obstructive Apnea") in anns
    assert (1838.0, 0.0, "Hypopnea") in anns
