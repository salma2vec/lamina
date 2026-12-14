import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./browser-tests',timeout:60000,use:{baseURL:'http://127.0.0.1:8000',headless:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
  webServer:{command:'python3 -m http.server 8000 --bind 127.0.0.1',url:'http://127.0.0.1:8000',reuseExistingServer:!process.env.CI}});
