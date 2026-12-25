import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = serve({ client: inngest, functions });
export const POST = serve({ client: inngest, functions });
export const PUT = serve({ client: inngest, functions });
