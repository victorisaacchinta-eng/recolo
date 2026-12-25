import { openBook } from '../src/server/recolo.js';
import { world } from '../src/server/world.js';

export function POST(request: Request): Promise<Response> {
  return openBook(world, request);
}
