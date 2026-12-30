import {database} from "../shopify.server";
import type {ActionFunctionArgs, LoaderFunctionArgs} from "react-router";
import {handleMetaDeauthorize} from "../lib/oauth/meta-deauthorize.server.js";

function hasQuery(value: unknown): value is Parameters<typeof handleMetaDeauthorize>[2] {
  return typeof value === "object" && value !== null && "query" in value && typeof value.query === "function";
}

function respond(request: Request) {
  if (!hasQuery(database)) return new Response(null, {status:503, headers:{"Cache-Control":"no-store"}});
  return handleMetaDeauthorize(request, process.env, database);
}

export const action = ({request}: ActionFunctionArgs) => respond(request);
export const loader = ({request}: LoaderFunctionArgs) => respond(request);
