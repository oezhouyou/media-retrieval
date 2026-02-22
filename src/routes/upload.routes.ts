import { Router } from 'express';
import { uploadCsv } from '../controllers/upload.controller';

const router = Router();

router.post('/', uploadCsv);

export default router;
