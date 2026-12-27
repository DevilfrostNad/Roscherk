<p align="center">
  <a href="README.md">Русский</a> · <strong>English</strong>
</p>
<p align="center">
  <img src="studio/build/icon.png" width="84" height="84" alt="">
</p>
<h1 align="center">Roscherk</h1>
<p align="center">
  <strong>Add handwritten signatures to PDFs, Word documents, Excel workbooks, and images</strong><br>
  Runs offline on Windows and macOS · Russian-language interface
</p>
<p align="center">
  <strong><a href="https://github.com/DevilfrostNad/Roscherk/releases/download/v1.0.0/Roscherk-Setup-x64.exe">Download for Windows x64 (.exe)</a></strong>
  &nbsp; · &nbsp;
  <strong><a href="https://github.com/DevilfrostNad/Roscherk/releases/download/v1.0.0/Roscherk-macOS.dmg">Download for macOS (.dmg)</a></strong>
</p>
<p align="center">
  <a href="https://github.com/DevilfrostNad/Roscherk/releases/tag/v1.0.0">Version 1.0.0</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#try-it-with-a-sample-pdf">Quick start</a> ·
  <a href="https://github.com/DevilfrostNad/Roscherk/releases/download/v1.0.0/SHA256SUMS.txt">SHA-256 checksums</a>
</p>

![Roscherk showing twelve signature designs and controls for ink color, line weight, and slant](docs/images/create.png)

Roscherk generates 12 signature designs from a name in Cyrillic or Latin script. You can also draw with a mouse or stylus, or import a photo and remove the background. Save your signature as a transparent PNG or place it anywhere on one or more pages.

Your documents stay on your computer. You can use the installed app without an internet connection, an account, or Microsoft Office.

## Installation

| Platform | How to install |
| --- | --- |
| [Windows x64](https://github.com/DevilfrostNad/Roscherk/releases/download/v1.0.0/Roscherk-Setup-x64.exe) | Run `Roscherk-Setup-x64.exe`, choose a destination folder, then open **Росчерк** from the Start menu. |
| [macOS 13 or later](https://github.com/DevilfrostNad/Roscherk/releases/download/v1.0.0/Roscherk-macOS.dmg) | Open `Roscherk-macOS.dmg`, drag **Росчерк** to Applications, then eject the disk image. One download covers Apple Silicon and Intel Macs. |

The Windows installer is unsigned. The macOS app is ad hoc signed and has not been notarized by Apple. Your system may show a warning or block the first launch.

## Try it with a sample PDF

The interface is in Russian. The labels below match the buttons in the app.

1. Open **Создание** (Create). Leave the example name in place and select the third design. For a fine blue line, try the first ink color and a line weight of 30–40%.
2. Select **Сохранить в библиотеку** (Save to library). Download the [sample PDF](docs/example.pdf), then select **Открыть документ** (Open document) to open it.
3. Drag the signature from the left panel onto the line at the bottom of the page. Drag the lower-right corner to resize it or the round handle above it to rotate it.
4. Select **Экспорт** (Export), choose PDF, and save a copy under a new name.

![A signature positioned on the sample PDF with resize and rotation handles](docs/images/editor.png)

<details>
<summary><strong>How the ballpoint effect works</strong></summary>

The [signature generator](studio/src/ink.js) traces letters and connecting strokes. The [ink renderer](studio/src/ballpoint.js) varies line width and ink density along each stroke. Intersections darken and the final strokes taper off. The right column shows the current rendering.

![Four signatures comparing the earlier and current ink rendering](docs/images/ballpoint.png)

</details>

## Working with multiple pages and files

- **Find signature fields** with **Найти поля подписи**. Roscherk looks for PDF signature fields and the words “Signature” and “Подпись”. Place signatures manually on scans without a text layer.
- **Reuse a layout** with **Создать шаблон**. Save the signature, typed name, and date together. Check the date each time you reuse a template.
- **Repeat a signature** with **На все страницы** to place it on every page. **На все файлы** copies all marks to the corresponding pages of other open files.
- **Export a batch** as a ZIP archive. Check each document before exporting.

## Supported formats

| Input | Export options |
| --- | --- |
| PDF | PDF |
| Word · DOC, DOCX | PDF and DOCX. DOC is also available for DOC input. |
| Excel · XLS, XLSX | PDF and XLSX. XLS is also available for XLS input. |
| Images · PNG, JPG, JPEG | PDF, PNG, JPG |

Choose PDF for fixed placement. Editing a Word document may move paragraphs and their attached signatures. Each visible Excel sheet is shown on a single page.

> [!IMPORTANT]
> Roscherk adds an image of a signature. It does not cryptographically verify identity. Use your own signature or obtain the owner's permission. Editing a digitally signed PDF may invalidate its existing signature.

You can password-protect your local library of signatures and templates using the lock icon. This is optional and disabled by default. Exported files are outside the encrypted library.

## Build from source

You need Git, Node.js 24 or 26, npm, and internet access to download dependencies.

```sh
git clone https://github.com/DevilfrostNad/Roscherk.git
cd Roscherk/studio
npm ci --ignore-scripts
npm start
```

Run these commands from the `studio` directory after installing dependencies.

| Command | Result |
| --- | --- |
| `npm test` | Tests the editor and export paths using [sample files](fixtures/). Requires a graphical session. |
| `npm run package:win` | Windows x64 installer in `release/Roscherk-Setup-x64.exe` |
| `npm run package:mac` | Universal disk image in `release/Roscherk-macOS.dmg`. Requires a Mac with Command Line Tools. |

[Development notes in Russian](studio/README.md) · [Third-party notices](THIRD_PARTY_NOTICES.txt)
