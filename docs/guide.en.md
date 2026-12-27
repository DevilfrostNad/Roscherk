# Roscherk 1.1 user guide

[Русский](guide.md) · [Download Roscherk](https://github.com/DevilfrostNad/Roscherk/releases/latest) · [Sample PDF](example-en.pdf)

## Install and choose a language

- **Windows x64** — run `Roscherk-Setup-x64.exe`, choose the installation folder, then open Roscherk from Start.
- **macOS 13 or later** — open `Roscherk-macOS.dmg`, drag Roscherk to Applications, eject the disk image, and open the app from Applications. The same image supports Intel and Apple Silicon.

Windows may warn about the unsigned installer. The Mac app is signed locally and has not been notarized by Apple. Your system may block the first launch.

The globe in the header opens **Language / Язык**. Choose **English**, **Русский**, or **System default**. The app uses Russian on Russian-language systems and English elsewhere. Changing languages keeps your documents open.

## Create a signature

1. Choose **Create → From name**. For *Alex Morgan*, choose **First name first**. If the family name comes first, select **Last name first**. For a family name with spaces, enter just the part you want to use or draw the full signature.
2. Select one of 12 designs. Choose **More designs** for a fresh set. Adjust line weight, slant, width, legibility, style, and flourish. For a fine blue pen, start at 30–40% line weight.
3. Click the preview to see your signature on white. Use **Download PNG** to save an image with a transparent background. **Save to library** keeps a copy on your computer.
4. Choose **Add to document** or drag the signature from the left panel of the editor.

Use **Draw** with a mouse, stylus, or touch screen. **Photo** can remove a light background from a JPG or PNG. Crop the photo to your signature before importing. Both modes also work for names outside the supported Latin and Russian alphabets.

## Edit documents

Open one or more files, or drop them into Roscherk. Supported inputs include PDF, DOC, DOCX, XLS, XLSX, PNG, JPG, and JPEG. The limit is 150 MB per file.

- Position a signature by dragging it. Use the corner handle to resize and the top handle to rotate. The right panel controls opacity and lists every mark.
- Add a date, printed name, or custom text. The arrow keys move the selected item. Hold Shift to move farther. Delete or Backspace removes it.
- **Find signature fields** looks for document text and PDF signature fields. Check suggested locations before exporting. Scans without a text layer require manual placement.
- **Apply to all pages** repeats the selected mark. **Apply to all files** copies all marks to the corresponding pages of the other files.
- **Create template** saves positions relative to the page, including the actual date and text. Review those values whenever you apply a template.

| Action | Windows | macOS |
| --- | --- | --- |
| Undo | Ctrl+Z | ⌘Z |
| Redo | Ctrl+Shift+Z | ⌘Shift+Z |
| Duplicate | Ctrl+D | ⌘D |
| Export | Ctrl+S | ⌘S |

## Export and review

Use **Export** to save a copy. Keep the original. For multiple documents, select the ZIP option and an output format common to all files. Each document must contain at least one mark.

Choose PDF for fixed placement. Word anchors images to paragraphs, so layout changes can move them. Excel previews each visible sheet on one page. Older DOC and XLS files go through a conversion step that may change complex formatting. Review the exported copy before sharing it.

## Privacy and updates

The lock icon lets you encrypt the local library of signatures and templates with a password of at least eight characters. Password protection is off by default. Roscherk cannot recover your password. Exported files are outside this protection. Export changes before closing the app or locking the library.

Version 1.0.0 needs a one-time manual upgrade. Starting with 1.1.0, Roscherk checks GitHub for stable releases after startup and every six hours. Downloads are verified in the background. Save your work and select **Update → Install and restart**. If the app cannot replace itself on your Mac, drag the new copy from the disk image to Applications.

To work fully offline, open the globe menu and clear **Automatically check for and download updates**. You can still select **Check for updates** manually.

Only use your own signature or one you have permission to use. Roscherk adds an image. It does not create a cryptographic digital signature. Editing a digitally signed PDF may invalidate its signature.
