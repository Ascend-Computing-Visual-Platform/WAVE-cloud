import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { FolderSummary } from "@/api/folders";
import { FolderTileMenu } from "./FolderTileMenu";

export function FolderCard({
  folder,
  workspaceSlug,
  onFolderClick,
  onFolderUpdated,
  onFolderRemoved,
}: {
  folder: FolderSummary;
  workspaceSlug?: string;
  onFolderClick?: (folder: FolderSummary) => void;
  onFolderUpdated?: (patch: Partial<FolderSummary>) => void;
  onFolderRemoved?: () => void;
}) {
  const navigate = useNavigate();
  const params = new URLSearchParams();
  if (workspaceSlug) params.set("workspace", workspaceSlug);
  params.set("group", folder.slug);
  const href = `/projects?${params.toString()}`;

  function handleActivate(e: React.MouseEvent | React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (
      target.closest(
        ".folder-tile-menu, .headless-menu, [data-slot='dropdown-menu-content']",
      )
    ) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (onFolderClick) {
      onFolderClick(folder);
    } else {
      void navigate(href);
    }
  }

  return (
    <div
      role="link"
      tabIndex={0}
      className="projectGroup hasContextMenu group w-full cursor-pointer text-left"
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        handleActivate(e);
      }}
    >
      <FolderCardBody
        folder={folder}
        workspaceSlug={workspaceSlug}
        onFolderUpdated={onFolderUpdated}
        onFolderRemoved={onFolderRemoved}
      />
    </div>
  );
}

function FolderCardBody({
  folder,
  workspaceSlug,
  onFolderUpdated,
  onFolderRemoved,
}: {
  folder: FolderSummary;
  workspaceSlug?: string;
  onFolderUpdated?: (patch: Partial<FolderSummary>) => void;
  onFolderRemoved?: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="groupWrapper">
      <div className="relative">
        <i
          className="folder far fa-folder transition-colors group-hover:bg-[var(--surface-container-high)]"
          aria-hidden
        />
      </div>
      <div className="content">
        <div className="flex items-center gap-2">
          <span className="name">{folder.name}</span>
        </div>
        <span className="projects">{t("folder.projectCount", { count: folder.project_count })}</span>
      </div>
      <div
        className="folder-tile-menu relative ml-auto flex items-center"
        role="presentation"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <FolderTileMenu
          folder={folder}
          workspaceSlug={workspaceSlug}
          onFolderUpdated={onFolderUpdated}
          onFolderRemoved={onFolderRemoved}
        />
      </div>
    </div>
  );
}

export function FolderCardSkeleton() {
  return <div className="folder-card-skeleton" aria-hidden />;
}
