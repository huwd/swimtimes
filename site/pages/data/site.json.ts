import type { APIRoute } from "astro";
import { loadSiteData } from "../../lib/data.ts";

export const GET: APIRoute = async () => new Response(JSON.stringify(await loadSiteData()));
