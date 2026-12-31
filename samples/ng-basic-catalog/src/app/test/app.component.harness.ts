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

import {ComponentHarness} from '@angular/cdk/testing';

/**
 * Test harness for testing the `AppComponent` sandbox component.
 */
export class AppComponentHarness extends ComponentHarness {
  static hostSelector = 'app-root';

  private readonly getErrorOverlayEl = this.locatorForOptional('.error-overlay');
  private readonly getErrorOverlayPre = this.locatorForOptional('.error-overlay pre');
  private readonly getWaitingPlaceholderEl = this.locatorForOptional('.sandbox-shell p');
  private readonly getSurfaceEl = this.locatorForOptional('a2ui-surface');

  async hasErrorOverlay(): Promise<boolean> {
    const el = await this.getErrorOverlayEl();
    return el !== null;
  }

  async getErrorText(): Promise<string | null> {
    const pre = await this.getErrorOverlayPre();
    return pre ? pre.text() : null;
  }

  async hasWaitingPlaceholder(): Promise<boolean> {
    const el = await this.getWaitingPlaceholderEl();
    return el !== null;
  }

  async hasSurface(): Promise<boolean> {
    const el = await this.getSurfaceEl();
    return el !== null;
  }

  private readonly getBasicTextEl = this.locatorForOptional('a2ui-basic-text');
  private readonly getBasicButtonEl = this.locatorForOptional('a2ui-basic-button');
  private readonly getBasicButtonInner = this.locatorFor('a2ui-basic-button button');

  async hasBasicText(): Promise<boolean> {
    return (await this.getBasicTextEl()) !== null;
  }

  async getBasicText(): Promise<string | null> {
    const el = await this.getBasicTextEl();
    return el ? el.text() : null;
  }

  async getBasicTextA2uiId(): Promise<string | null> {
    const el = await this.getBasicTextEl();
    return el ? el.getAttribute('data-a2ui-id') : null;
  }

  async hasBasicButton(): Promise<boolean> {
    return (await this.getBasicButtonEl()) !== null;
  }

  async getBasicButtonA2uiId(): Promise<string | null> {
    const el = await this.getBasicButtonEl();
    return el ? el.getAttribute('data-a2ui-id') : null;
  }

  async clickBasicButton(): Promise<void> {
    const el = await this.getBasicButtonInner();
    await el.click();
  }
}
