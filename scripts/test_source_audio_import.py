import hashlib, io, tempfile, unittest, urllib.error, zipfile
from pathlib import Path
from unittest.mock import patch
import import_source_audio as imp

class AudioArchiveCacheTest(unittest.TestCase):
 def test_verified_cache_corruption_and_pinned_hash(self):
  with tempfile.TemporaryDirectory() as root, patch.object(imp,'CACHE',Path(root)):
   b=io.BytesIO()
   with zipfile.ZipFile(b,'w') as z:z.writestr('sound.ogg',b'OggSsample')
   raw=b.getvalue();url='https://opengameart.org/example.zip'
   imp.save_archive(url,raw)
   self.assertEqual(imp.cached_archive(url,'zip',None),raw)
   self.assertEqual(imp.cached_archive(url,'zip',hashlib.sha256(raw).hexdigest()),raw)
   self.assertIsNone(imp.cached_archive(url,'zip','0'*64))
   imp.cache_paths(url)[0].write_bytes(raw+b'corrupted')
   self.assertIsNone(imp.cached_archive(url,'zip',None))
 def test_retry_after_is_bounded_and_not_ignored(self):
  def error(code,delay):return urllib.error.HTTPError('https://opengameart.org/example',code,'test',{'Retry-After':delay},None)
  self.assertEqual(imp.retry_delay(error(429,'5')),5)
  self.assertIsNone(imp.retry_delay(error(429,'60')))
  self.assertIsNone(imp.retry_delay(error(403,'1')))
  self.assertIsNone(imp.retry_delay(error(429,'Wed, 09 Dec 2026 10:00:00 GMT')))
 def test_cache_hit_never_requests_network(self):
  with tempfile.TemporaryDirectory() as root, patch.object(imp,'CACHE',Path(root)):
   raw=b'OggSfixture';source=('wind','author','https://opengameart.org/page','https://opengameart.org/wind.ogg','ogg')
   imp.save_archive(source[3],raw)
   with patch.object(imp.urllib.request,'urlopen',side_effect=AssertionError('network')):
    self.assertEqual(imp.fetch(source),(source,raw,None,'verified-cache'))

if __name__=='__main__':unittest.main()
