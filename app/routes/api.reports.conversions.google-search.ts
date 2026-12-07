import type {ActionFunctionArgs, LoaderFunctionArgs} from "react-router";
import {authenticate, database} from "../shopify.server";
import {handleGoogleSearchConversionsRequest} from "../lib/reporting/google-search-conversions-request.server.js";

export const loader = ({request}: LoaderFunctionArgs) =>
  handleGoogleSearchConversionsRequest(request, {authenticateAdmin: authenticate.admin, database});

export const action = ({request}: ActionFunctionArgs) =>
  handleGoogleSearchConversionsRequest(request, {authenticateAdmin: authenticate.admin, database});
