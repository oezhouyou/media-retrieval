import { Router } from 'express';
import artistsRoutes from './artists.routes';
import mediaRoutes from './media.routes';
import uploadRoutes from './upload.routes';

const router = Router();

router.use('/artists', artistsRoutes);
router.use('/media', mediaRoutes);
router.use('/upload', uploadRoutes);

export default router;
