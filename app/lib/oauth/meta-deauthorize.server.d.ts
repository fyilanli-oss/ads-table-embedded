export declare function handleMetaDeauthorize(
  request: Request,
  config: NodeJS.ProcessEnv,
  database: {query: (text: string, values: Buffer[]) => Promise<{rows: unknown[]}>},
): Promise<Response>;
