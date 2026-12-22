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

import {TestbedHarnessEnvironment} from '@angular/cdk/testing/testbed';
import {Component, signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ComponentComment} from '../component-comments';
import {PendingCommentsBar, TEST_ONLY} from './pending-comments-bar';
import {PendingCommentsBarHarness} from './test/pending-comments-bar.harness';

const {HOVER_CLICK_GUARD_MS, HOVER_CLOSE_DELAY_MS, HOVER_OPEN_DELAY_MS} = TEST_ONLY;

const SAMPLE_COMMENT: ComponentComment = {
  surfaceId: 'main',
  componentId: 'book_button',
  componentType: 'Button',
  text: 'Make primary',
};

@Component({
  standalone: true,
  imports: [PendingCommentsBar],
  template: `
    <input type="text" class="external-input" />
    <a2ui-composer-pending-comments-bar
      [comments]="comments()"
      [disabled]="disabled()"
      (selectComment)="onSelect($event)"
      (removeComment)="onRemove($event)"
      (clearComments)="onClear()"
    />
  `,
})
class PendingCommentsBarHost {
  readonly comments = signal<readonly ComponentComment[]>([]);
  readonly disabled = signal(false);
  readonly onSelect = vi.fn();
  readonly onRemove = vi.fn();
  readonly onClear = vi.fn();
}

describe('PendingCommentsBar', () => {
  let activeFixture: ComponentFixture<PendingCommentsBarHost> | null = null;

  afterEach(() => {
    vi.useRealTimers();
    activeFixture?.destroy();
    activeFixture = null;
  });

  async function createHost(initialComments: readonly ComponentComment[]): Promise<{
    fixture: ComponentFixture<PendingCommentsBarHost>;
    host: PendingCommentsBarHost;
    harness: PendingCommentsBarHarness;
  }> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [PendingCommentsBarHost],
    }).compileComponents();

    const fixture = TestBed.createComponent(PendingCommentsBarHost);
    activeFixture = fixture;
    fixture.componentInstance.comments.set(initialComments);
    fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const harness = await loader.getHarness(PendingCommentsBarHarness);
    return {fixture, host: fixture.componentInstance, harness};
  }

  it('starts closed as a compact pill and opens its popover on click with aria-controls linked', async () => {
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    expect(await harness.getSummary()).toBe('1 comment');
    expect(await harness.isOpen()).toBe(false);
    expect(await harness.getPillAriaExpanded()).toBe('false');
    expect(await harness.getPillAriaControls()).toBeNull();

    await harness.togglePopover();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);
    expect(await harness.isPopoverFocused()).toBe(true);
    expect(await harness.getPillAriaExpanded()).toBe('true');
    const popoverId = await harness.getPopoverId();
    expect(popoverId).toMatch(/^pending-comments-popover-\d+$/);
    expect(await harness.getPillAriaControls()).toBe(popoverId);
    expect(await harness.getItems()).toEqual([
      {label: 'Button #book_button', preview: 'Make primary'},
    ]);
    expect(await harness.getRemoveAriaLabelAt(0)).toBe('Remove comment on #book_button');

    await harness.togglePopover();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
    expect(await harness.getPillAriaExpanded()).toBe('false');
    expect(await harness.getPillAriaControls()).toBeNull();
  });

  it('opens on hover after a short delay without stealing focus and closes after leaving the popover', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);
    const externalInput = fixture.nativeElement.querySelector(
      '.external-input',
    ) as HTMLInputElement;
    externalInput.focus();

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS - 1);
    fixture.detectChanges();
    expect(await harness.isOpen()).toBe(false);

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(await harness.isOpen()).toBe(true);
    expect(document.activeElement).toBe(externalInput);

    // Leaving the pill and entering the popover before the close delay keeps it open.
    await harness.unhoverPill();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS - 50);
    await harness.hoverPopover();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS);
    fixture.detectChanges();
    expect(await harness.isOpen()).toBe(true);

    // Leaving the popover closes it after the grace period.
    await harness.unhoverPopover();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS);
    fixture.detectChanges();
    expect(await harness.isOpen()).toBe(false);
  });

  it('stays open on interleaved hover transitions when entering the popover before leaving the pill', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();
    await harness.hoverPopover();
    await harness.unhoverPill();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS * 2);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);

    await harness.unhoverPopover();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
  });

  it('cancels pending hover open on pointerdown so a slow click opens instead of toggling closed', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS - 50);
    await harness.pointerDownPill();
    vi.advanceTimersByTime(100);
    fixture.detectChanges();
    expect(await harness.isOpen()).toBe(false);

    await harness.pointerUpAndClickPill();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);
  });

  it('pins on an immediate click after hover opens and closes on a subsequent click', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();

    // Clicking within the guard window pins the popover rather than immediately closing it.
    vi.advanceTimersByTime(HOVER_CLICK_GUARD_MS - 1);
    await harness.togglePopover();
    await harness.unhoverPill();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS * 2);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);

    await harness.togglePopover();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
  });

  it('pins on a slow click that starts within the guard window and releases after it expires', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();

    vi.advanceTimersByTime(HOVER_CLICK_GUARD_MS / 2);
    await harness.pointerDownPill();
    vi.advanceTimersByTime(HOVER_CLICK_GUARD_MS);
    await harness.pointerUpAndClickPill();
    await harness.unhoverPill();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS * 2);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);
  });

  it('closes a hover-opened popover on click once open beyond the guard window', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS + HOVER_CLICK_GUARD_MS);
    fixture.detectChanges();
    expect(await harness.isOpen()).toBe(true);

    await harness.togglePopover();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
  });

  it('keeps a click-opened popover open on mouseleave and closes on outside click', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.togglePopover();
    await harness.unhoverPill();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS * 2);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);

    document.body.click();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
  });

  it('ignores modified Escape and closes on unmodified Escape while restoring focus from inside the popover', async () => {
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);
    await harness.togglePopover();
    fixture.detectChanges();

    const modifiedEscape = new KeyboardEvent('keydown', {
      key: 'Escape',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(modifiedEscape);
    fixture.detectChanges();

    expect(modifiedEscape.defaultPrevented).toBe(false);
    expect(await harness.isOpen()).toBe(true);

    await harness.pressEscapeOnPopover();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
    expect(await harness.isPillFocused()).toBe(true);
  });

  it('closes on Escape from the pill while open and is a no-op while closed', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);
    const pillButton = fixture.nativeElement.querySelector(
      '.pending-comments-pill',
    ) as HTMLButtonElement;
    pillButton.focus();

    const closedEscape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    pillButton.dispatchEvent(closedEscape);
    fixture.detectChanges();

    expect(closedEscape.defaultPrevented).toBe(false);
    expect(await harness.isOpen()).toBe(false);

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();
    await harness.pressEscapeOnPill();
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
    expect(await harness.isPillFocused()).toBe(true);
  });

  it('closes on Escape without stealing focus when focus is outside the popover and pill', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);
    const externalInput = fixture.nativeElement.querySelector(
      '.external-input',
    ) as HTMLInputElement;
    externalInput.focus();
    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();

    externalInput.dispatchEvent(
      new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}),
    );
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
    expect(document.activeElement).toBe(externalInput);
  });

  it('keeps a hover-opened popover open while focused and closes when focus leaves after mouseleave', async () => {
    vi.useFakeTimers();
    const {fixture, harness} = await createHost([SAMPLE_COMMENT]);
    const externalInput = fixture.nativeElement.querySelector(
      '.external-input',
    ) as HTMLInputElement;

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();
    await harness.unhoverPill();
    await harness.hoverPopover();
    await harness.focusPopover();
    await harness.unhoverPopover();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS * 2);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);

    externalInput.focus();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(false);
  });

  it('pins a hover-opened popover open across mouseleave after removing a comment', async () => {
    vi.useFakeTimers();
    const comments: ComponentComment[] = [
      {surfaceId: 'main', componentId: 'first_btn', componentType: 'Button', text: 'First'},
      {surfaceId: 'main', componentId: 'second_btn', componentType: 'Button', text: 'Second'},
    ];
    const {fixture, host, harness} = await createHost(comments);
    host.onRemove.mockImplementation((removed: ComponentComment) => {
      host.comments.update(list => list.filter(c => c.componentId !== removed.componentId));
    });

    await harness.hoverPill();
    vi.advanceTimersByTime(HOVER_OPEN_DELAY_MS);
    fixture.detectChanges();
    await harness.unhoverPill();
    await harness.hoverPopover();
    await harness.clickRemoveAt(0);
    fixture.detectChanges();
    await harness.unhoverPopover();
    vi.advanceTimersByTime(HOVER_CLOSE_DELAY_MS * 2);
    fixture.detectChanges();

    expect(await harness.isOpen()).toBe(true);
  });

  it('scopes remove-button focus restoration to its own overlay even when an earlier element shares its ID', async () => {
    const comments: ComponentComment[] = [
      {surfaceId: 'main', componentId: 'first_btn', componentType: 'Button', text: 'First'},
      {surfaceId: 'main', componentId: 'second_btn', componentType: 'Button', text: 'Second'},
    ];
    const {fixture, host, harness} = await createHost(comments);
    host.onRemove.mockImplementation((removed: ComponentComment) => {
      host.comments.update(list => list.filter(c => c.componentId !== removed.componentId));
    });

    await harness.openPopover();
    fixture.detectChanges();
    const popoverId = await harness.getPopoverId();
    expect(popoverId).not.toBeNull();

    const decoyContainer = document.createElement('div');
    decoyContainer.id = popoverId!;
    const decoyButton = document.createElement('button');
    decoyButton.className = 'remove-comment-button';
    decoyContainer.appendChild(decoyButton);
    document.body.prepend(decoyContainer);

    try {
      await harness.clickRemoveAt(0);
      fixture.detectChanges();

      expect(document.activeElement).not.toBe(decoyButton);
      expect((document.activeElement as HTMLElement | null)?.getAttribute('aria-label')).toBe(
        'Remove comment on #second_btn',
      );
    } finally {
      decoyContainer.remove();
    }
  });

  it('disambiguates labels and remove aria-labels across multiple surfaces', async () => {
    const comments: ComponentComment[] = [
      {surfaceId: 'header', componentId: 'title', componentType: 'Text', text: 'Bold'},
      {surfaceId: 'footer', componentId: 'title', componentType: null, text: 'Smaller'},
    ];
    const {fixture, harness} = await createHost(comments);

    expect(await harness.getSummary()).toBe('2 comments');

    await harness.openPopover();
    fixture.detectChanges();

    expect(await harness.getItems()).toEqual([
      {label: 'header · Text #title', preview: 'Bold'},
      {label: 'footer · #title', preview: 'Smaller'},
    ]);
    expect(await harness.getRemoveAriaLabelAt(0)).toBe('Remove comment on header #title');
    expect(await harness.getRemoveAriaLabelAt(1)).toBe('Remove comment on footer #title');
  });

  it('emits select, remove, and clear events and closes the popover on select and clear', async () => {
    const {fixture, host, harness} = await createHost([SAMPLE_COMMENT]);

    await harness.openPopover();
    fixture.detectChanges();
    await harness.clickItemAt(0);
    fixture.detectChanges();
    expect(host.onSelect).toHaveBeenCalledWith(SAMPLE_COMMENT);
    expect(await harness.isOpen()).toBe(false);

    await harness.openPopover();
    fixture.detectChanges();
    await harness.clickRemoveAt(0);
    fixture.detectChanges();
    expect(host.onRemove).toHaveBeenCalledWith(SAMPLE_COMMENT);
    expect(await harness.isOpen()).toBe(true);

    await harness.clickClear();
    fixture.detectChanges();
    expect(host.onClear).toHaveBeenCalledTimes(1);
    expect(await harness.isOpen()).toBe(false);
  });

  it('disables remove and clear buttons when disabled is true', async () => {
    const {fixture, host, harness} = await createHost([SAMPLE_COMMENT]);

    host.disabled.set(true);
    fixture.detectChanges();
    await harness.openPopover();
    fixture.detectChanges();

    expect(await harness.isClearDisabled()).toBe(true);
    expect(await harness.isRemoveDisabledAt(0)).toBe(true);
  });
});
