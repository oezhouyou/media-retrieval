import { Router } from 'express';
import artistsRoutes from './artists.routes';
import mediaRoutes from './media.routes';

const router = Router();

router.use('/artists', artistsRoutes);
router.use('/media', mediaRoutes);

export default router;
