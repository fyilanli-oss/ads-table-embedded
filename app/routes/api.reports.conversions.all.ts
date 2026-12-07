import type {ActionFunctionArgs, LoaderFunctionArgs} from "react-router";
import {authenticate, database} from "../shopify.server";
import {handleGoogleConversionsRequest} from "../lib/reporting/google-conversions-request.server.js";

export const loader = ({request}: LoaderFunctionArgs) =>
  handleGoogleConversionsRequest(request, {authenticateAdmin: authenticate.admin, database, includeAllProviders: true});

export const action = ({request}: ActionFunctionArgs) =>
  handleGoogleConversionsRequest(request, {authenticateAdmin: authenticate.admin, database, includeAllProviders: true});
