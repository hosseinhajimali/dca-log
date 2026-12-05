import express, { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { downloadBackup, restoreBackup, clearAllData } from '../controllers/backupController';
import { portableImport } from '../controllers/portableImportController';

const router = Router();

router.use(requireAuth);
// Backups easily exceed the default 100 KB. Signed-in users only.
router.use(express.json({ limit: '10mb' }));

router.get('/',         downloadBackup);
router.post('/restore', restoreBackup);
router.post('/import',  portableImport);   // custom export v2 → add/merge
router.delete('/clear', clearAllData);

export default router;
