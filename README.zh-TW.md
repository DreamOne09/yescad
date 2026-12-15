# NudgeCAD 社群版

[線上試用](https://dreamone09.github.io/nudgecad/) · [下載離線版](https://github.com/DreamOne09/nudgecad/releases/latest/download/NudgeCAD.html) · [英文文件與 AI 連線設定](README.md)

> 幫我把 18 人教室另出一版。白板左右兩側靠前牆各放一座寬 180 公分、深 60 公分的收納櫃，原本的家具和插座都保留。給我 PDF 和可編輯的圖面。

這是由 AI 助手根據既有教室圖面加入收納櫃的範例。[原始圖面](examples/Classroom-18.pdf) · [改好後的 PDF](examples/Classroom-storage.pdf) · [下載成品 ZIP](https://github.com/DreamOne09/nudgecad/releases/download/v0.4.0/Classroom-storage.zip)

**免安裝試用**　開啟[網頁](https://dreamone09.github.io/nudgecad/)，切換到「繁體中文」，選擇 **Classroom**，按 **Create drawing set**。接著選擇 **Move a row** 再出一次圖。第二份 ZIP 會保留原稿，並附上文字和 JSON 兩種差異摘要。你也可以用 **Open file** 匯入自己的 `.plan`。

| 委託 | 可以核對的內容 | 交付檔 |
| --- | --- | --- |
| 14 × 9 公尺的辦公室，容納 16 人 | 會議室、茶水間、每桌一個電源點 | [PDF](examples/Office-16.pdf) · [ZIP](https://github.com/DreamOne09/nudgecad/releases/download/v0.4.0/Office-16.zip) |
| 12 × 9 公尺的教室，18 人分成三排 | 中間 1.4 公尺走道、講桌、白板、每桌一個插座 | [PDF](examples/Classroom-18.pdf) · [ZIP](https://github.com/DreamOne09/nudgecad/releases/download/v0.4.0/Classroom-18.zip) |
| 最後一排課桌與插座一起往前移 30 公分 | 六組桌椅與插座移動，電力路徑從 37.246 公尺變為 35.446 公尺 | [PDF](examples/Classroom-revision.pdf) · [含原稿的 ZIP](https://github.com/DreamOne09/nudgecad/releases/download/v0.4.0/Classroom-revision.zip) |

網頁以離線規則處理上面三種委託。收納櫃等額外需求需要[連接 AI 助手](README.md#connect-an-ai-agent)，由助手理解條件、編寫圖面並核對結果。每份 ZIP 包含 A3 PDF、可編輯原稿、DXF、SVG、路徑與點位 CSV、JSON 及說明。AI 工具預設輸出到本機暫存資料夾，不會代寄給客戶。[中英文委託及驗收紀錄](ACCEPTANCE.md)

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

> 幫我把最後一排課桌和插座一起往前移 30 公分，其他都不要動。給我新版、原稿和差異摘要。

若想先審核點位提案，請 AI 另開本機審圖頁。在執行 MCP 的同一臺電腦開啟私人網址，接受提案後 AI 可取得最新圖面與匯出內容。只有本機連動模式會讓 AI 讀到你在該頁開啟的圖面。連結能讓持有人在本機存取圖面，請妥善保管。關閉 MCP 前請先匯出 .plan。

這是協調用草圖。線長只計平面投影，可能穿牆或重疊。尚未檢核高程、坡度、施工淨距、材料耗損與工程規範。請勿直接作為施工或採購依據。外部 DXF 僅統計模型空間的 LINE，未展開圖塊或聚合線。尚未支援 DWG。

[MIT 授權](LICENSE) · [圖面格式](FORMAT.md) · [回報問題](https://github.com/DreamOne09/nudgecad/issues)
