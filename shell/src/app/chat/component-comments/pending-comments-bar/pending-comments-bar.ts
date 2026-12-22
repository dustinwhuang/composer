/**
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {hasModifierKey} from '@angular/cdk/keycodes';
import {CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition} from '@angular/cdk/overlay';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {
  ComponentComment,
  componentCommentKey,
  hasMultipleCommentSurfaces,
} from '../component-comments';

/** Delay before hovering the pending comments pill opens the popover. */
const HOVER_OPEN_DELAY_MS = 200;

/** Delay before leaving the pill and popover closes an unpinned popover. */
const HOVER_CLOSE_DELAY_MS = 150;

/**
 * Grace window after hover opens the popover during which clicking the pill
 * pins it open instead of immediately closing a popover that just appeared.
 */
const HOVER_CLICK_GUARD_MS = 300;

/** Timing constants exposed for deterministic fake-timer unit tests. */
export const TEST_ONLY = {
  HOVER_OPEN_DELAY_MS,
  HOVER_CLOSE_DELAY_MS,
  HOVER_CLICK_GUARD_MS,
};

const POPOVER_POSITIONS: ConnectedPosition[] = [
  {originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6},
  {originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6},
  {originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6},
  {originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6},
];

let nextPendingCommentsPopoverId = 0;

/**
 * Compact pill displayed above the chat prompt input showing pending component
 * comments queued for the next Gemini turn, with a hover/click popover listing
 * individual comments and actions.
 */
@Component({
  selector: 'a2ui-composer-pending-comments-bar',
  standalone: true,
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, MatButtonModule, MatIconModule],
  templateUrl: './pending-comments-bar.ng.html',
  styleUrl: './pending-comments-bar.scss',
})
export class PendingCommentsBar {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  /** Pending component comments queued for the next turn. */
  readonly comments = input.required<readonly ComponentComment[]>();

  /** Whether mutating actions (remove and clear) are disabled. */
  readonly disabled = input<boolean>(false);

  /** Emits when the user clicks a pending comment to focus its component in the tree. */
  readonly selectComment = output<ComponentComment>();

  /** Emits when the user clicks the remove button on a pending comment. */
  readonly removeComment = output<ComponentComment>();

  /** Emits when the user clicks the Clear button. */
  readonly clearComments = output<void>();

  private readonly pillButton = viewChild<ElementRef<HTMLButtonElement>>('pillButton');
  private readonly connectedOverlay = viewChild(CdkConnectedOverlay);

  protected readonly isOpen = signal(false);

  protected readonly popoverId = `pending-comments-popover-${++nextPendingCommentsPopoverId}`;

  protected readonly popoverPositions = POPOVER_POSITIONS;

  protected readonly hasMultipleSurfaces = computed(() =>
    hasMultipleCommentSurfaces(this.comments()),
  );

  private pinnedOpen = false;
  private pinOnNextClick = false;
  private isPillHovered = false;
  private isPopoverHovered = false;
  private hoverOpenedAt: number | null = null;
  private hoverOpenTimer: ReturnType<typeof setTimeout> | null = null;
  private hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearHoverTimers();
    });
  }

  protected onPillPointerDown(event: PointerEvent): void {
    this.clearHoverOpenTimer();
    this.pinOnNextClick = event.button === 0 && this.isWithinHoverClickGuard();
  }

  protected togglePopover(): void {
    const shouldPinHoverOpen = this.pinOnNextClick || this.isWithinHoverClickGuard();
    this.pinOnNextClick = false;
    if (this.isOpen() && !shouldPinHoverOpen) {
      this.closePopover();
      return;
    }
    this.pinOpen();
    this.isOpen.set(true);
    this.focusPopoverAfterRender();
  }

  protected onPillMouseEnter(): void {
    this.isPillHovered = true;
    this.clearHoverCloseTimer();
    if (this.isOpen() || this.hoverOpenTimer !== null) {
      return;
    }
    this.hoverOpenTimer = setTimeout(() => {
      this.hoverOpenTimer = null;
      this.hoverOpenedAt = Date.now();
      this.isOpen.set(true);
    }, HOVER_OPEN_DELAY_MS);
  }

  protected onPillMouseLeave(): void {
    this.isPillHovered = false;
    this.pinOnNextClick = false;
    this.clearHoverOpenTimer();
    this.scheduleHoverClose();
  }

  protected onPopoverMouseEnter(): void {
    this.isPopoverHovered = true;
    this.clearHoverCloseTimer();
  }

  protected onPopoverMouseLeave(): void {
    this.isPopoverHovered = false;
    this.scheduleHoverClose();
  }

  protected onPopoverFocusIn(): void {
    this.clearHoverCloseTimer();
  }

  protected onPopoverFocusOut(event: FocusEvent): void {
    const popover = this.getPopoverElement();
    const nextTarget = event.relatedTarget;
    if (popover && nextTarget instanceof Node && popover.contains(nextTarget)) {
      return;
    }
    this.scheduleHoverClose(/* ignoreActiveFocusCheck= */ true);
  }

  protected onOverlayDetach(): void {
    if (this.isOpen()) {
      this.closePopover();
    }
  }

  protected onOutsideClick(event: MouseEvent): void {
    const pill = this.pillButton()?.nativeElement;
    if (pill && event.target instanceof Node && pill.contains(event.target)) {
      return;
    }
    this.closePopover();
  }

  protected onOverlayKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || hasModifierKey(event) || !this.isOpen()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.closePopover(/* restoreFocus= */ this.isFocusInPopover() || this.isFocusOnPill());
  }

  protected onSelectComment(comment: ComponentComment): void {
    this.closePopover();
    this.selectComment.emit(comment);
  }

  protected onRemoveComment(comment: ComponentComment, index: number): void {
    if (this.disabled()) {
      return;
    }
    const remainingCount = this.comments().length - 1;
    if (remainingCount > 0) {
      this.pinOpen();
    }
    this.removeComment.emit(comment);
    if (remainingCount > 0) {
      afterNextRender(
        () => {
          this.focusRemoveButtonAt(index);
        },
        {injector: this.injector},
      );
    }
  }

  protected onClearComments(): void {
    if (this.disabled()) {
      return;
    }
    this.closePopover();
    this.clearComments.emit();
  }

  protected commentTrackKey(comment: ComponentComment): string {
    return componentCommentKey(comment.surfaceId, comment.componentId);
  }

  private pinOpen(): void {
    this.clearHoverTimers();
    this.pinnedOpen = true;
    this.pinOnNextClick = false;
    this.hoverOpenedAt = null;
  }

  private closePopover(restoreFocus = false): void {
    this.clearHoverTimers();
    this.pinnedOpen = false;
    this.pinOnNextClick = false;
    this.isPopoverHovered = false;
    this.hoverOpenedAt = null;
    this.isOpen.set(false);
    if (restoreFocus) {
      this.pillButton()?.nativeElement.focus();
    }
  }

  private isWithinHoverClickGuard(): boolean {
    return (
      !this.pinnedOpen &&
      this.hoverOpenedAt !== null &&
      Date.now() - this.hoverOpenedAt < HOVER_CLICK_GUARD_MS
    );
  }

  private scheduleHoverClose(ignoreActiveFocusCheck = false): void {
    if (
      this.pinnedOpen ||
      !this.isOpen() ||
      this.isPillHovered ||
      this.isPopoverHovered ||
      (!ignoreActiveFocusCheck && this.isFocusInPopover())
    ) {
      return;
    }
    this.clearHoverCloseTimer();
    this.hoverCloseTimer = setTimeout(() => {
      this.hoverCloseTimer = null;
      if (
        !this.pinnedOpen &&
        !this.isPillHovered &&
        !this.isPopoverHovered &&
        !this.isFocusInPopover()
      ) {
        this.hoverOpenedAt = null;
        this.isOpen.set(false);
      }
    }, HOVER_CLOSE_DELAY_MS);
  }

  private focusPopoverAfterRender(): void {
    afterNextRender(
      () => {
        if (this.isOpen()) {
          this.getPopoverElement()?.focus();
        }
      },
      {injector: this.injector},
    );
  }

  private focusRemoveButtonAt(removedIndex: number): void {
    const popover = this.getPopoverElement();
    if (!popover) {
      return;
    }
    const removeButtons = popover.querySelectorAll<HTMLButtonElement>('.remove-comment-button');
    const targetButton = removeButtons[Math.min(removedIndex, removeButtons.length - 1)];
    if (targetButton && !targetButton.disabled) {
      targetButton.focus();
    }
  }

  private getPopoverElement(): HTMLElement | null {
    const overlayRef = this.connectedOverlay()?.overlayRef;
    if (!overlayRef?.hasAttached()) {
      return null;
    }
    return overlayRef.overlayElement.querySelector<HTMLElement>('.pending-comments-popover');
  }

  private isFocusInPopover(): boolean {
    const popover = this.getPopoverElement();
    const activeElement = this.document.activeElement;
    return popover !== null && activeElement instanceof Node && popover.contains(activeElement);
  }

  private isFocusOnPill(): boolean {
    const pill = this.pillButton()?.nativeElement;
    const activeElement = this.document.activeElement;
    return pill !== undefined && activeElement instanceof Node && pill.contains(activeElement);
  }

  private clearHoverOpenTimer(): void {
    if (this.hoverOpenTimer !== null) {
      clearTimeout(this.hoverOpenTimer);
      this.hoverOpenTimer = null;
    }
  }

  private clearHoverCloseTimer(): void {
    if (this.hoverCloseTimer !== null) {
      clearTimeout(this.hoverCloseTimer);
      this.hoverCloseTimer = null;
    }
  }

  private clearHoverTimers(): void {
    this.clearHoverOpenTimer();
    this.clearHoverCloseTimer();
  }
}
