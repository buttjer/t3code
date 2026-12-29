import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  countWaitingThreadsByEnvironment,
  toggleSoloEnvironment,
} from "@t3tools/client-runtime/state/thread-list";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentMachineKind } from "@t3tools/contracts/environment";
import { part, plural, useGT } from "gt-react";
import { LayoutGridIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { useUiStateStore } from "../../uiStateStore";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { resolveThreadLastVisitedAt, useSnoozeWakeClock } from "../Sidebar.logic";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const MAX_BADGE_COUNT = 99;

// `clockKey` only recomputes the count when a snooze ends.
function countWaiting(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  localLastVisitedAtById: Readonly<Record<string, string>>,
  delegatedUnderParent: ReadonlySet<string>,
  _clockKey: number,
) {
  return countWaitingThreadsByEnvironment(
    threads.map((thread) => {
      const lastVisitedAt = resolveThreadLastVisitedAt(
        thread.lastVisitedAt,
        localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
      );
      // Older servers send no visits, so only this device knows them.
      return thread.lastVisitedAt === undefined && lastVisitedAt !== undefined
        ? { ...thread, lastVisitedAt }
        : thread;
    }),
    { now: new Date().toISOString(), delegatedUnderParent },
  );
}

function RailButton(props: {
  readonly label: string;
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      side="right"
      label={props.label}
      render={
        <button
          type="button"
          aria-label={props.label}
          aria-pressed={props.pressed}
          onClick={props.onClick}
          className={cn(
            "relative flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            props.pressed
              ? "bg-sidebar-row-selected text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70 forced-colors:outline-2 forced-colors:outline-solid forced-colors:-outline-offset-2"
              : "text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground",
          )}
        />
      }
    >
      {props.children}
    </SharedTooltipTrigger>
  );
}

/** One-click access to the environment filter that the Projects menu edits in full. */
export function SidebarEnvironmentRail(props: {
  readonly environments: readonly {
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }[];
  readonly excludedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly machineByEnvironmentId: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  /** Unfiltered, so a hidden environment still shows that something waits there. */
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly onChange: (excludedIds: ReadonlySet<EnvironmentId>) => void;
}) {
  const gt = useGT();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const waitingCounts = countWaiting(
    props.threads,
    localLastVisitedAtById,
    props.delegatedUnderParent,
    useSnoozeWakeClock(props.threads),
  );
  const environmentIds = props.environments.map((environment) => environment.environmentId);
  const showsAll = !environmentIds.some((id) => props.excludedEnvironmentIds.has(id));

  return (
    <div
      role="group"
      aria-label={gt`Filter environments`}
      className="flex w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto overscroll-contain border-e border-sidebar-border/70 py-2 [scrollbar-width:none]"
    >
      <RailButton
        label={gt`All environments`}
        pressed={showsAll}
        onClick={() => props.onChange(new Set())}
      >
        <LayoutGridIcon aria-hidden className="size-4" />
      </RailButton>
      {props.environments.map(({ environmentId, label: name }) => {
        const count = waitingCounts.get(environmentId) ?? 0;
        return (
          <RailButton
            key={environmentId}
            label={
              count === 0
                ? name
                : gt`${plural(
                    { count },
                    {
                      one: part`${{ name }}: ${{ count }} thread needs you`,
                      other: part`${{ name }}: ${{ count }} threads need you`,
                    },
                  )}`
            }
            pressed={!showsAll && !props.excludedEnvironmentIds.has(environmentId)}
            onClick={() =>
              props.onChange(
                toggleSoloEnvironment({
                  environmentIds,
                  excludedEnvironmentIds: props.excludedEnvironmentIds,
                  environmentId,
                }),
              )
            }
          >
            <EnvironmentMachineIcon
              aria-hidden
              kind={props.machineByEnvironmentId.get(environmentId) ?? "server"}
              className="size-4.5"
            />
            {count > 0 ? (
              <span
                aria-hidden
                className="absolute -right-0.5 -bottom-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 text-3xs font-semibold text-primary-foreground tabular-nums ring-2 ring-sidebar"
              >
                {Math.min(count, MAX_BADGE_COUNT)}
              </span>
            ) : null}
          </RailButton>
        );
      })}
    </div>
  );
}
