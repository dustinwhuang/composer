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

import {
  BaseHarnessFilters,
  ComponentHarness,
  HarnessPredicate,
  TestKey,
} from '@angular/cdk/testing';
import {MatButtonHarness} from '@angular/material/button/testing';

/**
 * Harness for interacting with {@link PendingCommentsBar} and its CDK overlay
 * popover in unit tests.
 */
export class PendingCommentsBarHarness extends ComponentHarness {
  static hostSelector = 'a2ui-composer-pending-comments-bar';

  private readonly documentRootLocator = this.documentRootLocatorFactory();
  private readonly getSummaryElement = this.locatorFor('.pending-comments-summary');
  private readonly getPillButton = this.locatorFor('.pending-comments-pill');

  async getSummary(): Promise<string> {
    return (await (await this.getSummaryElement()).text()).replace(/\s+/g, ' ').trim();
  }

  async togglePopover(): Promise<void> {
    await (await this.getPillButton()).click();
  }

  async openPopover(): Promise<void> {
    if (!(await this.isOpen())) {
      await this.togglePopover();
    }
  }

  async hoverPill(): Promise<void> {
    await (await this.getPillButton()).dispatchEvent('mouseenter');
  }

  async pointerDownPill(): Promise<void> {
    await (await this.getPillButton()).dispatchEvent('pointerdown', {button: 0});
  }

  async pointerUpAndClickPill(): Promise<void> {
    const pill = await this.getPillButton();
    await pill.dispatchEvent('pointerup', {button: 0});
    await pill.dispatchEvent('click', {button: 0});
  }

  async unhoverPill(): Promise<void> {
    await (await this.getPillButton()).dispatchEvent('mouseleave');
  }

  async hoverPopover(): Promise<void> {
    await (await this.requirePopover()).hover();
  }

  async unhoverPopover(): Promise<void> {
    await (await this.requirePopover()).unhover();
  }

  async pressEscapeOnPill(): Promise<void> {
    await (await this.getPillButton()).sendKeys(TestKey.ESCAPE);
  }

  async isPillFocused(): Promise<boolean> {
    return (await this.getPillButton()).isFocused();
  }

  async isPopoverFocused(): Promise<boolean> {
    const popover = await this.getPopoverHarness();
    return popover ? popover.isFocused() : false;
  }

  async focusPopover(): Promise<void> {
    await (await this.requirePopover()).focus();
  }

  async pressEscapeOnPopover(): Promise<void> {
    await (await this.requirePopover()).pressEscape();
  }

  async isOpen(): Promise<boolean> {
    return (await this.getPopoverHarness()) !== null;
  }

  async getPillAriaExpanded(): Promise<string | null> {
    return (await this.getPillButton()).getAttribute('aria-expanded');
  }

  async getPillAriaControls(): Promise<string | null> {
    return (await this.getPillButton()).getAttribute('aria-controls');
  }

  async getPopoverId(): Promise<string | null> {
    const popover = await this.getPopoverHarness();
    return popover ? popover.getId() : null;
  }

  async getItems(): Promise<Array<{label: string; preview: string}>> {
    const popover = await this.getPopoverHarness();
    return popover ? popover.getItems() : [];
  }

  async clickItemAt(index: number): Promise<void> {
    await (await this.requirePopover()).clickItemAt(index);
  }

  async clickRemoveAt(index: number): Promise<void> {
    await (await this.requirePopover()).clickRemoveAt(index);
  }

  async isRemoveDisabledAt(index: number): Promise<boolean> {
    return (await this.requirePopover()).isRemoveDisabledAt(index);
  }

  async getRemoveAriaLabelAt(index: number): Promise<string | null> {
    return (await this.requirePopover()).getRemoveAriaLabelAt(index);
  }

  async clickClear(): Promise<void> {
    await (await this.requirePopover()).clickClear();
  }

  async isClearDisabled(): Promise<boolean> {
    return (await this.requirePopover()).isClearDisabled();
  }

  private async getPopoverHarness(): Promise<PendingCommentsPopoverHarness | null> {
    const popoverId = await this.getPillAriaControls();
    if (!popoverId) {
      return null;
    }
    return this.documentRootLocator.locatorForOptional(
      PendingCommentsPopoverHarness.with({id: popoverId}),
    )();
  }

  private async requirePopover(): Promise<PendingCommentsPopoverHarness> {
    const popover = await this.getPopoverHarness();
    if (!popover) {
      throw new Error('Pending comments popover is not open.');
    }
    return popover;
  }
}

interface PendingCommentsPopoverHarnessFilters extends BaseHarnessFilters {
  id?: string;
}

class PendingCommentsPopoverHarness extends ComponentHarness {
  static hostSelector = '.pending-comments-popover';

  static with(
    options: PendingCommentsPopoverHarnessFilters = {},
  ): HarnessPredicate<PendingCommentsPopoverHarness> {
    return new HarnessPredicate(PendingCommentsPopoverHarness, options).addOption(
      'id',
      options.id,
      async (harness, id) => (await harness.getId()) === id,
    );
  }

  private readonly getClearButton = this.locatorFor('.clear-comments-button');
  private readonly getItemHarnesses = this.locatorForAll(PendingCommentItemHarness);

  async getId(): Promise<string | null> {
    return (await this.host()).getAttribute('id');
  }

  async hover(): Promise<void> {
    await (await this.host()).dispatchEvent('mouseenter');
  }

  async unhover(): Promise<void> {
    await (await this.host()).dispatchEvent('mouseleave');
  }

  async isFocused(): Promise<boolean> {
    return (await this.host()).isFocused();
  }

  async focus(): Promise<void> {
    await (await this.host()).focus();
  }

  async pressEscape(): Promise<void> {
    await (await this.host()).sendKeys(TestKey.ESCAPE);
  }

  async getItems(): Promise<Array<{label: string; preview: string}>> {
    const items = await this.getItemHarnesses();
    return Promise.all(items.map(item => item.getSummary()));
  }

  async clickItemAt(index: number): Promise<void> {
    await (await this.getItemAt(index)).clickTarget();
  }

  async clickRemoveAt(index: number): Promise<void> {
    await (await this.getItemAt(index)).clickRemove();
  }

  async isRemoveDisabledAt(index: number): Promise<boolean> {
    return (await this.getItemAt(index)).isRemoveDisabled();
  }

  async getRemoveAriaLabelAt(index: number): Promise<string | null> {
    return (await this.getItemAt(index)).getRemoveAriaLabel();
  }

  async clickClear(): Promise<void> {
    await (await this.getClearButton()).click();
  }

  async isClearDisabled(): Promise<boolean> {
    return (await this.getClearButton()).getProperty<boolean>('disabled');
  }

  private async getItemAt(index: number): Promise<PendingCommentItemHarness> {
    const items = await this.getItemHarnesses();
    if (index < 0 || index >= items.length) {
      throw new Error(`Index ${index} out of bounds for pending comment items!`);
    }
    return items[index];
  }
}

class PendingCommentItemHarness extends ComponentHarness {
  static hostSelector = '.pending-comment-item';

  private readonly getTargetButton = this.locatorFor('.pending-comment-target');
  private readonly getLabelElement = this.locatorFor('.pending-comment-label');
  private readonly getPreviewElement = this.locatorFor('.pending-comment-preview');
  private readonly getRemoveButton = this.locatorFor(
    MatButtonHarness.with({selector: '.remove-comment-button'}),
  );

  async getSummary(): Promise<{label: string; preview: string}> {
    const label = await this.getLabelElement();
    const preview = await this.getPreviewElement();
    return {
      label: (await label.text()).replace(/\s+/g, ' ').trim(),
      preview: (await preview.text()).trim(),
    };
  }

  async clickTarget(): Promise<void> {
    await (await this.getTargetButton()).click();
  }

  async clickRemove(): Promise<void> {
    await (await this.getRemoveButton()).click();
  }

  async isRemoveDisabled(): Promise<boolean> {
    return (await this.getRemoveButton()).isDisabled();
  }

  async getRemoveAriaLabel(): Promise<string | null> {
    const button = await this.getRemoveButton();
    return (await button.host()).getAttribute('aria-label');
  }
}
