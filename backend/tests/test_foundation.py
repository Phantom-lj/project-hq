import os
import tempfile
import unittest
from pathlib import Path

class FoundationTest(unittest.TestCase):
    def test_clean_lifecycle(self):
        with tempfile.TemporaryDirectory() as tmp:
            os.environ['DATABASE_URL'] = 'sqlite:///' + str(Path(tmp) / 'test.db')
            os.environ['NOTION_TOKEN'] = ''
            from app.main import app
            from app.database import engine
            from fastapi.testclient import TestClient
            try:
                with TestClient(app) as c:
                    self.assertEqual(c.get('/api/health').json()['counts'], {'projects':0,'tasks':0,'ideas':0})
                    self.assertEqual(c.get('/api/overview').json()['projects_total'], 0)
                    p = c.post('/api/projects', json={'name':'Test project'}); self.assertEqual(p.status_code,200); pid=p.json()['id']
                    self.assertEqual(c.patch('/api/projects/'+pid,json={'progress':25}).json()['progress'],25)
                    self.assertEqual(c.get('/api/projects/'+pid+'/workspace').status_code,200)
                    records=[]
                    for kind in ['tasks','ideas','research','decisions','milestones']:
                        r=c.post('/api/'+kind,json={'title':'Test record','project_id':pid}); self.assertEqual(r.status_code,200,r.text); rid=r.json()['id']; records.append((kind,rid))
                        self.assertEqual(c.patch('/api/'+kind+'/'+rid,json={'title':'Updated record'}).status_code,200)
                        self.assertEqual(c.patch('/api/'+kind+'/'+rid,json={'project_id':'missing'}).status_code,422)
                    self.assertEqual(c.delete('/api/projects/'+pid).status_code,409)
                    self.assertEqual(c.get('/api/search',params={'q':'Updated record'}).status_code,200)
                    self.assertEqual(c.get('/api/integrations/notion/status').status_code,200)
                with TestClient(app) as c:
                    self.assertEqual(c.get('/api/projects/'+pid).json()['progress'],25)
                    for kind,rid in records:
                        self.assertEqual(c.delete('/api/'+kind+'/'+rid).status_code,200)
                    self.assertEqual(c.delete('/api/projects/'+pid).status_code,200)
                with TestClient(app) as c:
                    self.assertEqual(c.get('/api/health').json()['counts'],{'projects':0,'tasks':0,'ideas':0})
            finally:
                engine.dispose()

if __name__ == '__main__': unittest.main()
