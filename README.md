# Resume Builder

Compose an application resume from the tabs in your Google Doc. Start with an existing tab or assemble each section yourself, compare exact wording from different tabs, and export through your browser’s PDF print dialog.

## Local launch

Python 3 and a current Chrome or Firefox browser are sufficient.

```bash
cd resume-builder
python3 serve.py
```

Open [http://localhost:8765](http://localhost:8765). **Try an example** opens sample tabs you can use to learn the editor before connecting your account.

To prefill the Google Docs field, create a `.env` file beside `serve.py` with `RESUME_BUILDER_DEFAULT_DOC_URL=` followed by your Google Docs URL. A URL already saved in the browser takes precedence. The field starts blank when neither source supplies a URL. Git ignores `.env`.

## Google Cloud setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project you control. Enable the [Google Docs API](https://console.cloud.google.com/apis/library/docs.googleapis.com) in that project.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), configure the app name and contact email. For a personal Gmail account, select **External**, keep the app in **Testing**, and add the Google account that can open your resume Doc under **Audience → Test users**.
3. Under **Data Access**, add the scope `https://www.googleapis.com/auth/documents.readonly`. Google describes it as read access to your Google Docs. The builder requests content for the document URL you enter.
4. Under [Clients](https://console.cloud.google.com/auth/clients), create a **Web application** client. Add `http://localhost` and `http://localhost:8765` as **Authorized JavaScript origins**. The app uses Google’s browser popup, so the client ID is the only credential you enter in the builder.
5. In the app, select **Google Docs** and paste your resume document link and the client ID ending in `.apps.googleusercontent.com`. Select **Connect and scan tabs**, choose the account you added as a test user, and grant the read permission. If Google blocks the popup, allow popups for `localhost:8765` and try again.
6. Review the imported tab tree and save the tabs you want to use. When you edit the source Doc, use **Google Docs → Refresh from Google Docs** to scan it again. If your browser session has expired, Google may ask you to reconnect.

[Google OAuth client setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid) · [Google Docs access scopes](https://developers.google.com/workspace/docs/api/auth)

## Resume composition and export

- **Start from a tab** fills the editor with a resume you already wrote. **Compose from tabs** starts with the contact header and an empty outline.
- Under **Contact header**, choose or compare professional headlines from the source tabs. Under **Professional Summary**, pick one summary version.
- Under **Professional Experience**, import a role with its bullets or pick individual bullets. The picker groups bullets first by three shared keywords, then two, then employer. It shows the first word of the employer name. Search by wording, employer, topic, or source tab. Identical bullets from different roles list each source with its role title. **Compare** opens the current and alternate wording side by side.
- Under **Core Competencies** and **Technical Skills**, check individual competency entries or skill groups from any selected tabs and use **Add selected**. Under **Selected Projects**, use **Choose projects** to copy a standalone project or a Professional Experience bullet from the selected tabs or this draft. Use **Write a project** to enter one yourself.
- Set a **Page limit** when creating a resume or in **Draft details**. The default is two US Letter pages. The limit appears beside the draft title in the editor and in **Your drafts**. The outline flags sections that extend past the limit. When a suggested section cut fits, the print preview shows the resulting page count.
- On desktop, the editor and print preview scroll independently. Choosing a section brings it into view in the preview once the draft has content in that section.
- Use **Export PDF** and choose **Save as PDF** in the browser’s print dialog. Use the default scale and turn off browser headers and footers if they appear.
- **Export history** keeps a snapshot from when you opened the PDF dialog. It can reopen that draft as a copy.
- Drafts and imported wording are stored in the browser profile at the localhost address above. Refreshing Google Docs updates the available choices. A draft retains the exact wording you selected. **Disconnect Google** revokes the active permission grant. You can also revoke it from [Google Account permissions](https://myaccount.google.com/permissions).

## Import compatibility

The importer uses rules for Google Docs section headings and job layouts. It works best with familiar headings like **Work Experience** and **Technical Skills** and a clearly separated employer, job title, and date range. After importing a new layout, check the job details and the sections before using them in a draft. Unfamiliar headings, employer-first inline job headers, and resumes laid out in columns or sidebars can produce incomplete or misplaced entries. To bring in a PDF or Word resume, first put it in Google Docs and check the converted layout.
