import { crash } from '../src/server/recolo.js';
import { world } from '../src/server/world.js';

export function POST(request: Request): Promise<Response> {
  return crash(world, request);
}
