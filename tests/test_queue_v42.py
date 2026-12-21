import pathlib
import sys
import tempfile
import time
import unittest
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/"scripts"))
import queue_v42 as q

def sample(**kw):
    return dict(id="example", scene="flat-tracker", duration=85, fps=24,
        resolution="1080x1920",fx="basic",profile="original",camera="scene",strict=True,
        calibration_start=62,calibration_duration=5,max_chunk_seconds=10,
        budget_seconds=9000,max_retries=1,**{}) | kw

class QueueTests(unittest.TestCase):
    def test_full_episode(self):
        r=q.validate(sample());p=q.plan(r,2,8700)
        self.assertEqual(p["chunk_frames"],240)
        self.assertEqual(len(p["chunks"]),9)
        self.assertEqual(sum(x["frames"] for x in p["chunks"]),2040)
        self.assertEqual(p["chunks"][-1]["start_frame"],1920)
    def test_adaptive(self):
        self.assertEqual(q.plan(q.validate(sample(duration=55,calibration_start=20)),4,8999)["chunk_frames"],120)
    def test_budget_reject(self):
        with self.assertRaises(ValueError):q.plan(q.validate(sample()),2,100)
    def test_invalid_requests(self):
        for kw in [dict(fps=30),dict(id="../a"),dict(scene="../a"),dict(calibration_start=83),dict(budget_seconds=9001),dict(max_retries=2),dict(max_chunk_seconds=11),dict(duration=85.01),dict(audio="external")]:
            with self.subTest(kw=kw),self.assertRaises(ValueError):q.validate(sample(**kw))
    def test_last_chunk_minimum(self):
        r=q.validate(sample(duration=80.25));p=q.plan(r,1,8700)
        self.assertTrue(all(x["frames"]>=12 for x in p["chunks"]))
        self.assertEqual(sum(x["frames"] for x in p["chunks"]),1926)
    def test_budget_timeout(self):
        with self.assertRaises(TimeoutError):q.Budget(1.2).run([sys.executable,"-c","import time;time.sleep(8)"])
    def test_retry(self):
        with tempfile.TemporaryDirectory() as d:
            base=pathlib.Path(d);out=base/"work"/"chunk-01"
            b=q.Budget(60);report={"events":[]}
            with patch.object(b,"run",side_effect=[RuntimeError("fault"),None]),patch.object(q,"checked_video",return_value={"renderSeconds":1}):
                _,_,path=q.render(q.validate(sample()),0,24,out,b,report,"chunk-01",1)
            self.assertEqual(path.name,"chunk-01-retry")
            self.assertEqual([e["status"] for e in report["events"]],["failed","passed"])
    def test_retry_limit(self):
        with tempfile.TemporaryDirectory() as d:
            b=q.Budget(60);report={"events":[]}
            with patch.object(b,"run",side_effect=RuntimeError("fault")) as run:
                with self.assertRaises(RuntimeError):q.render(q.validate(sample()),0,24,pathlib.Path(d)/"work"/"chunk-01",b,report,"chunk-01",1)
                self.assertEqual(run.call_count,2)
