import { logger } from "./logger";

export const DEFAULT_TAG_NAME = "NotebookLM";
export const DEFAULT_TAG_COLOR = "#2EA8E5";
export const DEFAULT_MAX_COLORED_TAGS = 9;

export interface TagColorPlan {
  shouldAssign: boolean;
  reason: "already-colored" | "assign" | "limit-reached" | "disabled";
}

export interface TagColorMapLike {
  size: number;
  has(name: string): boolean;
  get(name: string): { color: string; position?: number } | undefined;
}

/**
 * Decide whether to assign a Zotero tag color without exceeding Zotero's 9-color cap
 * or overwriting an existing user color assignment.
 */
export function planTagColorAssignment(
  existingColors: TagColorMapLike,
  tagName: string,
  enabled: boolean,
  maxColoredTags = DEFAULT_MAX_COLORED_TAGS,
): TagColorPlan {
  if (!enabled) {
    return { shouldAssign: false, reason: "disabled" };
  }

  const normalized = tagName.trim().normalize();
  if (existingColors.has(normalized)) {
    return { shouldAssign: false, reason: "already-colored" };
  }

  if (existingColors.size >= maxColoredTags) {
    return { shouldAssign: false, reason: "limit-reached" };
  }

  return { shouldAssign: true, reason: "assign" };
}

export interface MarkUploadedOptions {
  tagName?: string;
  tagColor?: string;
  tagColorEnabled?: boolean;
}

export interface MarkUploadedResult {
  tagAdded: boolean;
  colorAssigned: boolean;
  colorPlanReason: TagColorPlan["reason"];
}

/**
 * Resolve the target bibliographic parent item, add the NotebookLM tag, and
 * assign Zotero's native blue color (#2EA8E5) so a blue circle indicator renders
 * in the Zotero items list.
 */
export async function markItemUploaded(
  item: ZoteroItem,
  options: MarkUploadedOptions = {},
): Promise<MarkUploadedResult> {
  const tagName = (options.tagName ?? DEFAULT_TAG_NAME).trim() || DEFAULT_TAG_NAME;
  const tagColor = (options.tagColor ?? DEFAULT_TAG_COLOR).trim() || DEFAULT_TAG_COLOR;
  const tagColorEnabled = options.tagColorEnabled ?? true;

  let targetItem = item;
  if (item.isAttachment() && typeof item.parentItemID === "number") {
    const parent = Zotero.Items.get(item.parentItemID);
    if (parent) {
      targetItem = parent;
    }
  }

  const tagAdded = targetItem.addTag(tagName);
  if (tagAdded) {
    await targetItem.saveTx();
  }

  const libraryID = targetItem.libraryID;
  const existingColors = Zotero.Tags.getColors(libraryID);
  const maxColors = Zotero.Tags.MAX_COLORED_TAGS ?? DEFAULT_MAX_COLORED_TAGS;
  const plan = planTagColorAssignment(existingColors, tagName, tagColorEnabled, maxColors);

  let colorAssigned = false;
  if (plan.shouldAssign) {
    await Zotero.Tags.setColor(libraryID, tagName, tagColor);
    colorAssigned = true;
    logger.info(`Assigned blue indicator color (${tagColor}) to tag '${tagName}'.`);
  } else if (plan.reason === "limit-reached") {
    logger.warn(
      `Skipped assigning color to '${tagName}': Zotero already has ${existingColors.size}/${maxColors} colored tags.`,
    );
  }

  return {
    tagAdded,
    colorAssigned,
    colorPlanReason: plan.reason,
  };
}
