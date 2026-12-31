const fs = require("fs"),
  { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
  try {
    const p = await b.newPage();
    const pages = fs.readFileSync("REPORT.md", "utf8").trim().split("\n---\n");
    const html = pages
      .map(
        (s, i) =>
          "<section><header>UMBRA &nbsp; / &nbsp; FIELD OPERATIONS &nbsp; • &nbsp; 241812 <span>0" +
          (i + 1) +
          " / 06</span></header>" +
          s
            .trim()
            .split("\n")
            .map((l) =>
              l.startsWith("# ")
                ? "<h1>" + l.slice(2) + "</h1>"
                : l.startsWith("## ")
                  ? "<h2>" + l.slice(3) + "</h2>"
                  : l.startsWith("    ")
                    ? "<pre>" + l.slice(4) + "</pre>"
                    : l
                      ? "<p>" + l + "</p>"
                      : "",
            )
            .join("") +
          "</section>",
      )
      .join("");
    await p.setContent(
      "<style>@page{size:A4;margin:0}body{margin:0;color:#152c41;font:14px/1.43 Arial}section{box-sizing:border-box;width:210mm;padding:15mm 16mm;break-before:page}header{font:bold 12px Arial;letter-spacing:2px;color:#146a70;border-bottom:3px solid;padding-bottom:12px}span{float:right}h1{font-size:32px;margin:19px 0 12px;letter-spacing:-1px}h2{font-size:17px;color:#08716a;margin:15px 0 5px}p{margin:7px 0}pre{background:#eaf2f4;font:13px/1.5 Consolas,monospace;margin:0;padding:1px 10px}</style>" +
        html,
    );
    console.log(
      await p.evaluate(() =>
        Array.from(document.querySelectorAll("section"), (e) => {
          let size = 14;
          while (e.offsetHeight > 1110 && size > 11)
            e.style.fontSize = (size -= 0.25) + "px";
          return e.offsetHeight;
        }),
      ),
    );
    await p.pdf({
      path: "241812.pdf",
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await b.close();
  }
})();
