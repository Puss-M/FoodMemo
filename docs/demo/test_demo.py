"""Run with Python Playwright + Chromium: python docs/demo/test_demo.py."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 375, "height": 780})
    requests = []
    errors = []
    page.on("request", lambda r: requests.append(r.url))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
    visible = page.locator("article:visible")
    expect(visible).to_have_count(3)
    page.get_by_role("button", name="我关注的人").click()
    expect(visible).to_have_count(2)
    page.get_by_role("button", name="收藏青花椒拌面").click()
    page.get_by_role("button", name="我的收藏").click()
    expect(visible).to_have_count(1)
    expect(visible).to_contain_text("青花椒")
    page.get_by_role("button", name="收藏青花椒拌面").click()
    expect(page.get_by_role("status")).to_contain_text("还没有收藏")
    page.get_by_role("button", name="全部餐评").click()
    page.get_by_role("button", name="收藏南瓜浓汤").click()
    page.reload()
    page.get_by_role("button", name="我的收藏").click()
    expect(visible).to_have_count(0)
    assert not any(url.startswith(("https:", "http:")) for url in requests)
    assert not errors, errors
    browser.close()
    print("PASS: mobile filters, save/remove, reset, no HTTP requests or script errors")
