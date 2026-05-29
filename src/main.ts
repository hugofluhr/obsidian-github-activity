import { App, Notice, Plugin, PluginSettingTab, Setting } from "obsidian";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

interface GitHubActivitySettings {
  scriptPath: string;
  sectionHeader: string;
  templatePath: string;
}

const DEFAULT_SETTINGS: GitHubActivitySettings = {
  scriptPath: "/Users/hugofluhr/code/github-reports/daily_report.py",
  sectionHeader: "## GitHub Activity",
  templatePath: "templates/github-report-template.md",
};

const DATE_RE = /^(\d{4}-\d{2}-\d{2})$/;

export default class GitHubActivityPlugin extends Plugin {
  settings: GitHubActivitySettings;

  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: "insert-github-activity",
      name: "Insert GitHub Activity",
      callback: () => this.insertActivity(),
    });

    this.addSettingTab(new GitHubActivitySettingTab(this.app, this));
  }

  async insertActivity() {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("No active file.");
      return;
    }

    const match = file.basename.match(DATE_RE);
    if (!match) {
      new Notice(`File name "${file.basename}" is not a date (expected YYYY-MM-DD).`);
      return;
    }
    const date = match[1];

    new Notice(`Fetching GitHub activity for ${date}…`);

    const { scriptPath, sectionHeader, templatePath } = this.settings;
    const vaultBase = (this.app.vault.adapter as any).basePath;
    const absTemplatePath = `${vaultBase}/${templatePath}`;
    const inner = `python "${scriptPath}" --date ${date} --template "${absTemplatePath}" --print-only`;
    const cmd = `/bin/zsh -l -c "${inner.replace(/"/g, '\\"')}"`;

    let stdout: string;
    try {
      const result = await execAsync(cmd, {
        timeout: 360_000,
      });
      stdout = result.stdout.trim();
    } catch (err: any) {
      const msg = err.stderr?.trim() || err.message;
      console.error("[github-activity] error:", err);
      new Notice(`GitHub Activity error:\n${msg}`, 0);
      return;
    }

    let content = await this.app.vault.read(file);

    const sectionIndex = content.indexOf(`\n${sectionHeader}`);
    if (sectionIndex !== -1) {
      content = content.slice(0, sectionIndex);
    }

    content = content.trimEnd() + `\n\n${sectionHeader}\n\n${stdout}\n`;
    await this.app.vault.modify(file, content);
    new Notice("GitHub Activity inserted.");
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class GitHubActivitySettingTab extends PluginSettingTab {
  plugin: GitHubActivityPlugin;

  constructor(app: App, plugin: GitHubActivityPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Script path")
      .setDesc("Absolute path to daily_report.py")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.scriptPath)
          .onChange(async (value) => {
            this.plugin.settings.scriptPath = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Template path")
      .setDesc("Vault-relative path to the report template (e.g. templates/github-report-template.md)")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.templatePath)
          .onChange(async (value) => {
            this.plugin.settings.templatePath = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Section header")
      .setDesc("Markdown heading used for the activity section")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.sectionHeader)
          .onChange(async (value) => {
            this.plugin.settings.sectionHeader = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
