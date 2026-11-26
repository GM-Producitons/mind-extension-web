import {
  authorizeActivityRequest,
  unauthorizedActivityResponse,
} from "../_guard";
import { handleActivitySwitch } from "../_switch";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!authorizeActivityRequest(request)) return unauthorizedActivityResponse();
  return handleActivitySwitch(request);
}
