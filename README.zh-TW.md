# NudgeCAD 社群版

[線上試用](https://dreamone09.github.io/nudgecad/) · [下載離線版](https://github.com/DreamOne09/nudgecad/releases/latest/download/NudgeCAD.html) · [英文文件與 AI 連線設定](README.md)

打開範例，按下 **Move E04 right 1.2 m**。E04 會向右移 1,200 mm，電力線長由 17.41 m 增加至 18.61 m，給水與排水各維持 3.66 m 與 2.44 m。按 **Undo** 即可復原。

| 操作 | 功能 |
| --- | --- |
| 拖曳點位 | 以 100 mm 為單位吸附。也可在右側輸入整數毫米座標 |
| Open file | 開啟自有的 .plan 或唯讀檢視文字 DXF 的圖層統計 |
| Edit source | 貼入 AI 產生的指令或直接編輯圖面 |
| Use with AI | 複製含目前圖面的提示詞，或查看 MCP 設定 |
| Export | 儲存 .plan、DXF、SVG、CSV 或 JSON。匯出包含全部圖層 |

瀏覽器可離線運作，重新整理前請先下載 .plan。網頁沒有內建聊天模型。使用外部 AI 時，請先確認圖面可以交由對方處理。

## 給 AI 的範例任務

> 使用 NudgeCAD 的範例圖面，將 E04 往右移 1,200 mm，保持其他點位與連線不變。把修改後的 plan 傳給 draft_plan，列出各系統變更前後的長度，並產生 SVG 與 CSV。

這是協調用草圖。線長只計平面投影，可能穿牆或重疊。尚未檢核高程、坡度、施工淨距、材料耗損與工程規範。請勿直接作為施工或採購依據。外部 DXF 僅統計模型空間的 LINE，未展開圖塊或聚合線。尚未支援 DWG。

[圖面格式](FORMAT.md) · [回報問題](https://github.com/DreamOne09/nudgecad/issues)
