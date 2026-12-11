import { createHandler } from "./oauth.mjs";

Deno.serve(createHandler(Deno.env));
