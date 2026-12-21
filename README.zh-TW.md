# YesCAD 社群版

**[開啟配線核對範例](https://dreamone09.github.io/yescad/?example=audit&lang=zh)** · [下載修正版與核對表](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Audit.zip)

按圖上的紅色標記放大衝突，或從核對表選「只修這條線」。展開「圖層用途」，把這張範例圖的 X13 設為「障礙物」，就會找到第 5 處衝突。按「修正配線」可一次處理 4 條線。P05 找不到重合端點，另有一段弧線未納入檢查，兩項都會留在核對表供確認。自訂圖層用途只用於這次檢查，會沿用到後續修改，原圖層名稱不變。重新開檔時請依專案重新指定。

[試用自動繞線](https://dreamone09.github.io/yescad/?example=routing&lang=zh) · [修正既有衝突](https://dreamone09.github.io/yescad/?example=conflict&lang=zh) · [下載離線版](https://github.com/DreamOne09/yescad/releases/latest/download/YesCAD.html) · [英文文件與 AI 連線設定](README.md#connect-an-ai-agent)

## 移動插座，讓配線繞過柱子

> 把 P03 往左移 160 公分。如果配線會穿過柱子，幫我繞開，給我新版工程圖和 PDF。

開啟[繁中範例](https://dreamone09.github.io/yescad/?example=routing&lang=zh)，按「衝突」看原本會穿過 C1 柱的路徑，再按「標出變更」看修正結果。配電端 DB-1 維持原位，配線中心線距柱邊 51 毫米。預設間距 50 毫米是示範設定，請依專案調整。

[原圖](examples/routing.dxf) · [新版 DXF](examples/routed.dxf) · [A3 核對圖](examples/Routing-review.pdf) · [完整 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Routing.zip)

移動插座時會自動避開可辨識的障礙物。要處理圖面原有的配線衝突，可請已連接的 AI 助手「檢查並修正整張圖的配線」，或開啟[有衝突的圖面](https://dreamone09.github.io/yescad/?example=conflict&lang=zh)並按「修正配線」。若端點落在障礙物內、配線已鎖定或找不到可驗證的路徑，會保留上一版。

僅檢查可辨識的二維 DXF 圖層與幾何。自訂圖層、隱藏物件、不同高程或特殊圖塊可能未納入檢查。仍需核對實際圖面、尺寸、管線間距和工地條件。[繞線規則與限制](ROUTING.md)

## 接著說，插座和配線一起移動

> 把最右邊的插座往左移 30 公分。
>
> 再往下移 5 公分。

在已連接 YesCAD 的 AI 對話中，只要提供一次原始 DXF，後續指示就能沿用最新圖面。若使用本機工作區，只需分享一次，後續請在同一個 AI 對話裡說明修改需求。每一版都會核對檔案。按「停止分享」即可中止助手存取這份圖面。

[開啟繁中範例](https://dreamone09.github.io/yescad/?example=wiring&lang=zh)，按「試試『再往下移 5 公分』」，再按「放大修改處」。兩次移動的是同一個 P03。配電盤端保持原位，插座標籤、端點與可移動的轉角一起調整，該段配線從 2,950 縮短為 2,650，再到 2,600 毫米。

[原圖](examples/wiring.dxf) · [第一版 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Wiring-R01.zip) · [第二版 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Wiring-R02.zip) · [新版 DXF](examples/wiring-revised.dxf) · [A3 核對圖](examples/Wiring-review.pdf)

自動連動適用於可辨識的插座圖塊，且插入點與配線圖層的直線或開放直線段聚合線端點完全重合。找不到連線時會提示，遇到鎖定或接點衝突會停止改圖。固定端之間可能產生斜線，請核對。尚未提供電路判讀或施工檢核。[支援範圍和驗收方式](WIRING.md)

## 交給 AI 一張既有工程圖

> 把最右邊的插座往左移 30 公分，將 Meeting 改名為 Studio。

[原始 DXF](examples/retrofit.dxf) · [新版 DXF](examples/revised.dxf) · [A3 核對圖](examples/DXF-review.pdf) · [完整 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/DXF-revision.zip)

**直接交給助手**　把 DXF 附在已連接 YesCAD 的 AI 對話裡，說明要改什麼、需要哪些檔案。助手會讀取圖面，找出目標，產生副本。若對話工具無法讀取附件，可請助手開啟本機工作區，拖入 DXF、寫下需求，按「分享給本機 AI 助手」，再回到對話請助手完成。瀏覽器會核對助手產生的 ZIP。外部 AI 服務可能處理圖面資料，請先確認授權。

**免安裝試用**　開啟[繁中範例](https://dreamone09.github.io/yescad/?example=dxf&lang=zh)，比對「原稿」、「標出變更」和「新版」。也能拖入自己的圖，輸入「把 P03 往左移 30 公分」或「將 Meeting 改名為 討論室」。公開網頁使用本機規則，檔案留在裝置上。下載 ZIP 可取得原稿、新版、PDF、三張 SVG 和變更紀錄。直接輸入下一句就能繼續改。第二版起，ZIP 會附上最初的原圖及歷次修改摘要。

支援 4 MB 內的 ASCII 或 UTF-8 文字 DXF，可移動部分二維物件、更換簡單文字。單位不明時，請先確認。圖塊的屬性文字會跟著移動，獨立配線及尺寸標註需另行檢查。PDF 和 SVG 是簡化核對圖，範例省略的一個橢圓仍保留於 DXF。目前無法直接讀入 DWG、PDF 或掃描檔。[範例驗收與限制](DXF.md)

## 建立平面圖與修改教室配置

> 幫我把 18 人教室另出一版。白板左右兩側靠前牆各放一座寬 180 公分、深 60 公分的收納櫃，原本的家具和插座都保留。給我 PDF 和可編輯的圖面。

[原始圖面](examples/Classroom-18.pdf) · [改好後的 PDF](examples/Classroom-storage.pdf) · [下載含原稿的 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-storage.zip)

**免安裝試用**　開啟[繁中教室範例](https://dreamone09.github.io/yescad/?example=storage&lang=zh)，按「預覽圖面」，切換「原稿」、「標出變更」與「新版」。綠框會標出兩座新櫃子。你可以直接下載新版 PDF，或下載含原稿與變更紀錄的 ZIP。關閉預覽不會修改圖面。

| 委託 | 可以核對的內容 | 交付檔 |
| --- | --- | --- |
| 14 × 9 公尺的辦公室，容納 16 人 | 會議室、茶水間、每桌一個電源點 | [PDF](examples/Office-16.pdf) · [ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Office-16.zip) |
| 12 × 9 公尺的教室，18 人分成三排 | 中間 1.4 公尺走道、講桌、白板、每桌一個插座 | [PDF](examples/Classroom-18.pdf) · [ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-18.zip) |
| 最後一排課桌與插座一起往前移 30 公分 | 六組桌椅與插座移動，電力路徑從 37.246 公尺變為 35.446 公尺 | [PDF](examples/Classroom-revision.pdf) · [含原稿的 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-revision.zip) |
| 白板兩側各加一座收納櫃 | 每座寬 180、深 60 公分，既有家具與插座維持原位 | [PDF](examples/Classroom-storage.pdf) · [含原稿的 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-storage.zip) |

網頁以離線規則處理上面四種委託，可用 **Open file** 匯入自己的 `.plan`。其他客製需求可[連接 AI 助手](README.md#connect-an-ai-agent)，由助手理解條件、編寫圖面並核對結果。新圖 ZIP 含 8 個檔案，改圖 ZIP 另附原稿、標出變更的 SVG、文字和 JSON 差異摘要，共 12 個檔案。AI 工具預設寫入本機暫存資料夾，不會代寄給客戶。[中英文委託及驗收紀錄](ACCEPTANCE.md)

按 **Review a 3-point example**，可以試用一次修改三個點位的審圖流程。按 **Show original** 比對原圖，再選 **Apply changes** 套用，或選 **Discard** 退回。公開網頁使用預設示範，實際 AI 連動需在本機設定 MCP。

| 操作 | 功能 |
| --- | --- |
| 拖曳點位 | 以 100 mm 為單位吸附。也可在右側輸入整數毫米座標 |
| Open file | 開啟自有的 .plan，或匯入文字 DXF 以修改圖面及檢視圖層 |
| Edit source | 貼入 AI 產生的指令或直接編輯圖面 |
| Use with AI | 複製含目前圖面的提示詞，或查看 MCP 設定 |
| Export | 儲存 .plan、DXF、SVG、CSV 或 JSON。匯出包含全部圖層 |

瀏覽器可離線運作，重新整理前請先下載 .plan。網頁沒有內建聊天模型。使用外部 AI 時，請先確認圖面可以交由對方處理。

## 給 AI 的範例任務

> 幫我把最後一排課桌和插座一起往前移 30 公分，其他都不要動。給我新版、原稿和差異摘要。

若想先審核點位提案，請 AI 另開本機審圖頁。在執行 MCP 的同一臺電腦開啟私人網址，接受提案後 AI 可取得最新圖面與匯出內容。只有本機連動模式會讓 AI 讀到你在該頁開啟的圖面。連結能讓持有人在本機存取圖面，請妥善保管。關閉 MCP 前請先匯出 .plan。

這是協調用草圖。線長只計平面投影，可能穿牆或重疊。尚未檢核高程、坡度、施工淨距、材料耗損與工程規範。請勿直接作為施工或採購依據。外部 DXF 的線長統計僅計入模型空間的 LINE。

[MIT 授權](LICENSE) · [圖面格式](FORMAT.md) · [回報問題](https://github.com/DreamOne09/yescad/issues)
