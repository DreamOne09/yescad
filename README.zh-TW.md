# NudgeCAD 社群版

[線上試用](https://dreamone09.github.io/nudgecad/) · [下載離線版](https://github.com/DreamOne09/nudgecad/releases/latest/download/NudgeCAD.html) · [英文文件與 AI 連線設定](README.md)

> 幫我做好 12 人辦公室的水電配置概念圖，要有會議室、茶水間，每桌一個電力點。把 PDF 和可編輯檔打包給我。

網頁的 **Create drawing set** 會直接下載 8 份檔案，包含 A3 圖面、可編輯原稿、DXF、SVG、路徑與點位 CSV、JSON 及說明。離線範本只讀取辦公室人數與尺寸，例如「12 人辦公室，14 × 9 公尺」，固定配置一間會議室與茶水間。其他需求可由 AI 依照委託撰寫圖面，再呼叫 `complete_project` 交付檔案。預設輸出到本機暫存資料夾，請另存成品。工具不會代寄給客戶。

[查看 PDF 成品](examples/office-sheet.pdf) · [下載範例交付包](https://github.com/DreamOne09/nudgecad/releases/download/v0.3.0/Office-12.zip)

按 **Review a 3-point example**，可以試用一次修改三個點位的審圖流程。按 **Show original** 比對原圖，再選 **Apply changes** 套用，或選 **Discard** 退回。公開網頁使用預設示範，實際 AI 連動需在本機設定 MCP。

| 操作 | 功能 |
| --- | --- |
| 拖曳點位 | 以 100 mm 為單位吸附。也可在右側輸入整數毫米座標 |
| Open file | 開啟自有的 .plan 或唯讀檢視文字 DXF 的圖層統計 |
| Edit source | 貼入 AI 產生的指令或直接編輯圖面 |
| Use with AI | 複製含目前圖面的提示詞，或查看 MCP 設定 |
| Export | 儲存 .plan、DXF、SVG、CSV 或 JSON。匯出包含全部圖層 |

瀏覽器可離線運作，重新整理前請先下載 .plan。網頁沒有內建聊天模型。使用外部 AI 時，請先確認圖面可以交由對方處理。

## 給 AI 的範例任務

> 呼叫 open_workspace，把本機的私人審圖連結給我。用 propose_edit 將 E03 與 E04 往右移 600 mm，W03 往下移 300 mm，排水保持原樣。列出各系統線長差異，等我確認。

在執行 MCP 的同一臺電腦開啟這個網址。接受後，AI 可以用 read_workspace 取得最新圖面與匯出內容。只有本機連動模式會讓 AI 讀到你在該頁開啟的圖面。連結能讓持有人在本機存取圖面，請妥善保管。關閉 MCP 前請先匯出 .plan。

這是協調用草圖。線長只計平面投影，可能穿牆或重疊。尚未檢核高程、坡度、施工淨距、材料耗損與工程規範。請勿直接作為施工或採購依據。外部 DXF 僅統計模型空間的 LINE，未展開圖塊或聚合線。尚未支援 DWG。

[MIT 授權](LICENSE) · [圖面格式](FORMAT.md) · [回報問題](https://github.com/DreamOne09/nudgecad/issues)
