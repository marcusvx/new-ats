import type { FastifyPluginAsync } from "fastify";
import type { ISearchService } from "../../domain/repositories/ISearchService";
import type { Db } from "@new-ats/db";
import { schema } from "@new-ats/db";

interface ApplicationsParams {
  id: string;
}

interface ApplicationsQuery {
  q?: string;
  stage?: string;
  status?: string;
  page?: string;
  size?: string;
}

interface ViewParams {
  id: string;
}

export function buildCandidateRoutes(
  searchService: ISearchService,
  db: Db,
): FastifyPluginAsync {
  return async (fastify) => {
    // GET /jobs/:id/applications — screening view
    fastify.get<{ Params: ApplicationsParams; Querystring: ApplicationsQuery }>(
      "/jobs/:id/applications",
      {
        schema: {
          params: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
        },
      },
      async (req) => {
        const { id } = req.params;
        const { q, stage, status, page, size } = req.query;

        return searchService.searchApplications({
          jobId: id,
          q,
          stage,
          status,
          page: page ? parseInt(page, 10) : 1,
          size: size ? parseInt(size, 10) : 20,
        });
      },
    );

    // POST /candidates/:id/view — async view audit (fire-and-forget)
    fastify.post<{ Params: ViewParams }>(
      "/candidates/:id/view",
      {
        schema: {
          params: {
            type: "object",
            properties: { id: { type: "string" } },
            required: ["id"],
          },
        },
      },
      async (req, reply) => {
        const { id } = req.params;
        const viewedBy = req.headers["x-user-id"] as string | undefined;

        if (viewedBy) {
          // Fire-and-forget — do not await
          setImmediate(async () => {
            try {
              await db.insert(schema.candidateViewAudit).values({
                candidateId: id,
                viewedBy,
              });
            } catch (err) {
              req.log.error({ err }, "Failed to write candidate view audit");
            }
          });
        }

        return reply.status(202).send({ accepted: true });
      },
    );
  };
}
