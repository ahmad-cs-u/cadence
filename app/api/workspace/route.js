import { cookies } from "next/headers";
import { handleWorkspace } from "../../../lib/backend.mjs";

async function route(request) {
  return handleWorkspace(request, await cookies());
}

export { route as GET, route as POST, route as PUT, route as DELETE };
