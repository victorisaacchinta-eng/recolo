import { pulse } from '../src/server/recolo.js';
import { world } from '../src/server/world.js';

export function GET(): Promise<Response> {
  return pulse(world);
}

/** Some watchers only ask for the number and leave the word away. */
export async function HEAD(): Promise<Response> {
  const { status, headers } = await pulse(world);
  return new Response(null, { status, headers });
}
