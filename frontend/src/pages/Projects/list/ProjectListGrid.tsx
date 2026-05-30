import type { ProjectSummary } from "@/types/workspace";

import { FolderCardSkeleton } from "./FolderCard";

import { ProjectTile, ProjectTileSkeleton } from "./ProjectTile";



export function ProjectListGrid({

  projects,

  workspaceSlug,

  onProjectUpdated,

  onProjectRemoved,

}: {

  projects: ProjectSummary[];

  workspaceSlug?: string;

  onProjectUpdated?: (projectId: string, patch: Partial<ProjectSummary>) => void;

  onProjectRemoved?: (projectId: string) => void;

}) {

  return (

    <div className="listlist grid w-full grid-cols-2 gap-4 overflow-hidden pb-4 xl:grid-cols-3">

      <div className="col-span-3 inline-flex w-full flex-1 flex-col gap-4">

        <div id="projectList">

          <div>

            <div className="projectList mb-6 grid w-full grid-cols-2 gap-6 p-1 xl:grid-cols-3">

              {projects.map((p) => (

                <ProjectTile

                  key={p.id}

                  project={p}

                  workspaceSlug={workspaceSlug}

                  onProjectUpdated={(patch) => onProjectUpdated?.(p.id, patch)}

                  onProjectRemoved={() => onProjectRemoved?.(p.id)}

                />

              ))}

            </div>

          </div>

        </div>

      </div>

    </div>

  );

}



export function ProjectListGridSkeleton({ showFolders = true }: { showFolders?: boolean }) {

  return (

    <div className="listlist grid w-full grid-cols-2 gap-4 overflow-hidden pb-4 xl:grid-cols-3">

      <div className="col-span-3 inline-flex w-full flex-1 flex-col gap-4">

        {showFolders ? (

          <div data-react="ProjectGroupList">

            <div className="relative">

              <div className="groupList grid grid-cols-2 gap-6 p-1 xl:grid-cols-3">

                <FolderCardSkeleton />

                <FolderCardSkeleton />

              </div>

            </div>

          </div>

        ) : null}

        <div id="projectList">

          <div>

            <div className="projectList mb-6 grid w-full grid-cols-2 gap-6 p-1 xl:grid-cols-3">

              <ProjectTileSkeleton />

              <ProjectTileSkeleton />

              <ProjectTileSkeleton />

            </div>

          </div>

        </div>

      </div>

    </div>

  );

}

