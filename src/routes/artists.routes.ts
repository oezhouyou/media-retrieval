import { Router } from 'express';
import * as artistsController from '../controllers/artists.controller';

const router = Router();

router.get('/', artistsController.listArtists);
router.get('/:id', artistsController.getArtist);
router.get('/:id/media', artistsController.listArtistMedia);

export default router;
