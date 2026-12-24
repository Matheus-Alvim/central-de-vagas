import contextlib
import io
import json
import pathlib
import subprocess
import tempfile
import unittest
from scan_repo import detect, scan

class TestScanner(unittest.TestCase):
    def test_pattern_and_no_value(self):
        fake=b"sk-or-v1-"+b"x"*64
        out=detect("file.js",b"const token = '"+fake+b"';")
        self.assertEqual(out,[{"category":"openrouter_key","line":1}])
        self.assertNotIn(fake.decode(),json.dumps(out))

    def test_env_template(self):
        self.assertFalse(detect(".env.example",b"API_KEY=your_key\n"))
        categories={r["category"] for r in detect(".env",b"API_KEY=not-a-real-credential-123\n")}
        self.assertIn("tracked_environment_file",categories)
        self.assertIn("configured_env_credential_review",categories)

    def test_deleted_history_detected(self):
        with tempfile.TemporaryDirectory() as d:
            r=pathlib.Path(d)
            def g(*args):subprocess.run(["git","-C",d,*args],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            g("init");g("config","user.email","test@example.invalid");g("config","user.name","Test")
            secret="gsk_"+"a"*40
            (r/"file.txt").write_text(secret);g("add",".");g("commit","-m","fixture");(r/"file.txt").write_text("safe");g("add",".");g("commit","-m","remove fixture")
            self.assertEqual(scan(r,False,10000)["findings"],[])
            result=scan(r,True,10000);self.assertTrue(any(x["scope"]=="historical_blob" and x["category"]=="groq_key" for x in result["findings"]))
            self.assertNotIn(secret,json.dumps(result))

if __name__=="__main__":unittest.main()
