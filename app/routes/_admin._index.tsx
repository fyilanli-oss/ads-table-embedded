import type {LoaderFunctionArgs} from "react-router";
import {authenticate} from "../shopify.server";

export async function loader({request}: LoaderFunctionArgs) {
  const {redirect} = await authenticate.admin(request);
  return redirect("/settings");
}

export default function AdsTableHome() {
  return null;
}
