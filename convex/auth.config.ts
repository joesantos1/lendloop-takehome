// Clerk is the identity provider; Convex verifies the Clerk JWT.
// Set CLERK_JWT_ISSUER_DOMAIN in the Convex deployment environment.
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: "convex",
    },
  ],
};
