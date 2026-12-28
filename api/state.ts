import { state } from '../src/server/recolo.js';
import { world } from '../src/server/world.js';

export function GET(request: Request): Promise<Response> {
  return state(world, request);
}
