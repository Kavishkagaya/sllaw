import { chatRoute } from "@sllaw/api";
import { after } from "next/server";

export const POST = (req: Request) => chatRoute(req, after);
