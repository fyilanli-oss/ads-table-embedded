import type {ActionFunctionArgs, LoaderFunctionArgs} from "react-router";
import {handleMetaDeauthorize} from "../lib/oauth/meta-deauthorize.server.js";

export const action = ({request}: ActionFunctionArgs) => handleMetaDeauthorize(request);
export const loader = ({request}: LoaderFunctionArgs) => handleMetaDeauthorize(request);
