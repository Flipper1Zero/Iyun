"""Public checks for interchange data boundaries with fictional records only."""
import unittest
import tempfile
from pathlib import Path
import bridge as b

class PublicInterchangeTests(unittest.TestCase):
    def test_envelope_and_tamper(self):
        key=b'x'*32
        signed=b.sign(key,{'fixture':True})
        self.assertEqual(b.unwrap(key,signed),{'fixture':True})
        signed['body']['fixture']=False
        with self.assertRaises(b.Reject):b.unwrap(key,signed)
    def test_duplicate_and_nonfinite_rejected(self):
        for raw in ['{"x":1,"x":2}','{"x":NaN}']:
            with self.assertRaises(b.Reject):b.parse(raw)
    def test_files_are_exclusive(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'out'
            b.private_dir(p)
            receipt=b.local_write(p,'fictional.json',b'{}')
            self.assertEqual(receipt['sha256'],b.sha(b'{}'))
            with self.assertRaises(FileExistsError):b.local_write(p,'fictional.json',b'{}')
            with self.assertRaises(b.Reject):b.local_write(p,'../outside',b'{}')
    def test_no_actual_bank_in_public_repo(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'fixture.jsonl'
            p.write_text('{}\n')
            with self.assertRaises(b.Reject):b.inventory(p,p)
    def test_no_gold_in_policy(self):
        self.assertFalse(b.POLICY['rankable'])
        self.assertFalse(b.POLICY['gold_approved'])
        self.assertIsNone(b.POLICY['semantic_scores'])

if __name__=='__main__':unittest.main()
