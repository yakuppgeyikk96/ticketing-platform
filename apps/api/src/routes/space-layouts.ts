import type { FastifyPluginCallbackZod } from "fastify-type-provider-zod";
import { requireAuth } from "../auth/require-auth.ts";
import { requireRoles } from "../auth/require-roles.ts";
import {
  createSpaceLayoutBodySchema,
  createSpaceLayoutResponseSchema,
  problemSchema,
  spaceLayoutsResponseSchema,
  spaceParamsSchema,
  spaceLayoutVersionParamsSchema,
  spaceLayoutVersionResponseSchema,
  saveSpaceLayoutDocumentBodySchema,
  publishSpaceLayoutVersionBodySchema,
} from "@ticketing/contracts";
import {
  createSpaceLayout,
  listSpaceLayouts,
  getSpaceLayoutVersion,
  saveSpaceLayoutDocument,
  publishSpaceLayoutVersion,
} from "../space-layouts/service.ts";
import { NotFoundError } from "../errors.ts";

export const spaceLayoutsRoutes: FastifyPluginCallbackZod = (fastify) => {
  fastify.get(
    "/:layoutId/versions/:versionId",
    {
      onRequest: requireAuth,
      preHandler: requireRoles("owner", "admin", "staff"),
      schema: {
        params: spaceLayoutVersionParamsSchema,
        response: {
          200: spaceLayoutVersionResponseSchema,
          400: problemSchema,
          401: problemSchema,
          403: problemSchema,
          404: problemSchema,
        },
      },
    },
    async (request) => {
      const result = await getSpaceLayoutVersion(fastify.db, request.params);
      if (!result) {
        throw new NotFoundError(
          "layout-version-not-found",
          "Layout version not found",
        );
      }
      return result;
    },
  );

  fastify.get(
    "/",
    {
      onRequest: requireAuth,
      preHandler: requireRoles("owner", "admin", "staff"),
      schema: {
        params: spaceParamsSchema,
        response: {
          200: spaceLayoutsResponseSchema,
          400: problemSchema,
          401: problemSchema,
          403: problemSchema,
          404: problemSchema,
        },
      },
    },
    async (request) => {
      return await listSpaceLayouts(fastify.db, request.params);
    },
  );

  fastify.post(
    "/",
    {
      onRequest: requireAuth,
      preHandler: requireRoles("owner", "admin"),
      schema: {
        params: spaceParamsSchema,
        body: createSpaceLayoutBodySchema,
        response: {
          201: createSpaceLayoutResponseSchema,
          400: problemSchema,
          401: problemSchema,
          403: problemSchema,
          404: problemSchema,
        },
      },
    },
    async (request, reply) => {
      const spaceLayout = await createSpaceLayout(fastify.db, {
        ...request.params,
        ...request.body,
      });

      return reply.code(201).send(spaceLayout);
    },
  );

  fastify.put(
    "/:layoutId/versions/:versionId/document",
    {
      onRequest: requireAuth,
      preHandler: requireRoles("owner", "admin"),
      schema: {
        params: spaceLayoutVersionParamsSchema,
        body: saveSpaceLayoutDocumentBodySchema,
        response: {
          200: spaceLayoutVersionResponseSchema,
          400: problemSchema,
          401: problemSchema,
          403: problemSchema,
          404: problemSchema,
          409: problemSchema,
        },
      },
    },
    async (request) => {
      return await saveSpaceLayoutDocument(
        fastify.db,
        request.params,
        request.body,
      );
    },
  );

  fastify.post(
    "/:layoutId/versions/:versionId/publish",
    {
      onRequest: requireAuth,
      preHandler: requireRoles("owner", "admin"),
      schema: {
        params: spaceLayoutVersionParamsSchema,
        body: publishSpaceLayoutVersionBodySchema,
        response: {
          200: spaceLayoutVersionResponseSchema,
          400: problemSchema,
          401: problemSchema,
          403: problemSchema,
          404: problemSchema,
          409: problemSchema,
          422: problemSchema,
        },
      },
    },
    async (request) => {
      return await publishSpaceLayoutVersion(
        fastify.db,
        request.params,
        request.body,
      );
    },
  );
};
