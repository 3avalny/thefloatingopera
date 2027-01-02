import unittest
from tools.search_snapshot import parts, VOICES

class SnapshotTests(unittest.TestCase):
    def test_all_unknown(self):
        self.assertEqual(parts({'voice_scope':{'unknown'}},''),{})
        self.assertEqual(set(parts({'voice_scope':{'all'}},'')['unspecified']),set(VOICES))

    def test_alto(self):
        tags = {'voice_scope':{'specified'},'voice':{'Alto'},'ensemble':{'Chorus'}}
        self.assertEqual(set(parts(tags,'')['chorus']),set(VOICES[1:4]))
        tags['ensemble']={'Solo'}
        self.assertEqual(parts(tags,''),{})

    def test_mixed(self):
        tags={'voice_scope':{'specified'},'voice':{'Soprano','Tenor','Baritone','Alto','Bass'},'ensemble':{'Chorus','Solo'}}
        self.assertFalse(parts(tags,'Ambiguous casting'))
        out=parts(tags,'Soprano / Tenor / Baritone / SATB chorus')
        self.assertNotIn('Contralto',out['solo'])
        self.assertNotIn('Baritone',out['chorus'])
        self.assertIn('Baritone',out['solo'])
        self.assertIn('Contralto',out['chorus'])
