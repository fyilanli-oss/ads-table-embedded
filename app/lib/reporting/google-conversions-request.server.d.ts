export function handleGoogleConversionsRequest(request: Request, dependencies: {
  authenticateAdmin: (request: Request) => Promise<unknown>;
  database: unknown;
  includeAllProviders?: boolean;
}): Promise<Response>;
