/* eslint-disable no-undef */

// کلاس اصلی تحلیل بازار
class MarketOIAnalysis {
    constructor() {
        this.data = {};
        this.dates = [
            '14040726',
            '14040727',
            '14040728',
            '14040729',
            '14040730',
            '14040803',
            '14040804',
            '14040805',
            '14040806'
        ];
        this.chart = null;
        this.maxDisplayDays = 21;
        this.marketOI = {};
        this.lastSuccessfulDate = null;
    }

    async init() {
        try {
            await this.loadAllData();
            this.calculateMarketOI();
            this.renderChart();
            this.updateStats();
            this.addTooltips();
        } catch (error) {
            console.error('خطا در اجرای برنامه:', error);
        }
    }

    async loadAllData() {
        for (const date of this.dates) {
            try {
                const response = await fetch(`processed_data_${date}.json`);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                const jsonData = await response.json();
                this.data[date] = jsonData;
                this.lastSuccessfulDate = date;
                console.log(`✅ ${date}: ${jsonData.length} نماد بارگذاری شد`);
            } catch (error) {
                console.error(`❌ خطا در بارگذاری ${date}:`, error);
            }
        }
    }

    getDisplayDates() {
        return this.dates.length > this.maxDisplayDays
            ? this.dates.slice(-this.maxDisplayDays)
            : this.dates;
    }

    calculateMarketOI() {
        const filteredDates = [];

        for (const date of this.dates) {
            if (!this.data[date]) continue;

            let totalBuyOI = 0;
            let totalSellOI = 0;
            let totalWeight = 0;

            const filteredData = this.data[date].filter(item => (
                item.volume_7days >= (0.6 * item.monthly_volume)
            ));

            filteredData.forEach(item => {
                const weight = item.volume_7days;
                const buyRatio = Number(item.buy_ratio) || 0;
                const sellRatio = Number(item.sell_ratio) || 0;

                const buyOI = buyRatio < 1
                    ? (1 - buyRatio) * weight
                    : -(buyRatio - 1) * weight;

                const sellOI = sellRatio > 1
                    ? (sellRatio - 1) * weight
                    : -(1 - sellRatio) * weight;

                totalBuyOI += buyOI;
                totalSellOI += sellOI;
                totalWeight += weight;
            });

            if (totalWeight > 0) {
                this.marketOI[date] = {
                    buyOI: totalBuyOI / totalWeight,
                    sellOI: totalSellOI / totalWeight,
                    netOI: (totalBuyOI + totalSellOI) / totalWeight,
                    symbolCount: filteredData.length,
                    totalSymbols: this.data[date].length,
                    filteredSymbols: filteredData.length,
                    totalVolume: totalWeight
                };
                filteredDates.push(date);
            }
        }

        if (filteredDates.length > 0) {
            this.dates = filteredDates;
        } else {
            console.warn('⚠️ هیچ تاریخی شرایط فیلتر را ندارد.');
        }
    }

    calculateMovingAverage(data, period) {
        const result = [];
        for (let i = 0; i < data.length; i += 1) {
            if (i < period - 1) {
                result.push(null);
            } else {
                let sum = 0;
                for (let j = 0; j < period; j += 1) sum += data[i - j];
                result.push(sum / period);
            }
        }
        return result;
    }

    renderChart() {
        const canvas = document.getElementById('marketChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const displayDates = this.getDisplayDates();

        const labels = displayDates.map(d => this.formatDate(d));
        const buyData = displayDates.map(d => this.marketOI[d]?.buyOI ?? 0);
        const sellData = displayDates.map(d => this.marketOI[d]?.sellOI ?? 0);
        const netData = displayDates.map(d => this.marketOI[d]?.netOI ?? 0);

        const maPeriod = Math.max(2, Math.floor(displayDates.length / 2));
        const trendData = this.calculateMovingAverage(netData, maPeriod);
        const pointColors = netData.map(value => (
            value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
        ));

        if (this.chart) this.chart.destroy();

        this.chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyData,
                        backgroundColor: 'rgba(34, 197, 94, 0.7)',
                        borderColor: 'rgba(34, 197, 94, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 22 : 36,
                        order: 1
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 2,
                        borderRadius: 8,
                        barThickness: displayDates.length > 10 ? 22 : 36,
                        order: 1
                    },
                    {
                        label: 'خالص OI',
                        data: netData,
                        type: 'line',
                        borderColor: 'rgba(251, 191, 36, 1)',
                        backgroundColor: 'rgba(251, 191, 36, 0.05)',
                        borderWidth: 3,
                        pointRadius: 5,
                        pointBackgroundColor: pointColors,
                        pointBorderColor: pointColors,
                        tension: 0.25,
                        order: 2
                    },
                    {
                        label: `خط روند (MA ${maPeriod})`,
                        data: trendData,
                        type: 'line',
                        borderColor: 'rgba(107, 114, 128, 0.9)',
                        borderWidth: 2,
                        borderDash: [6, 6],
                        pointRadius: 0,
                        tension: 0.2,
                        fill: false,
                        order: 3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { intersect: false, mode: 'index' },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            font: { size: 13 },
                            padding: 12,
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15,23,42,0.92)',
                        padding: 12,
                        cornerRadius: 8,
                        titleFont: { weight: 'bold', size: 13 },
                        bodyFont: { size: 12 },
                        displayColors: true,
                        callbacks: {
                            afterLabel: context => {
                                const date = displayDates[context.dataIndex];
                                const data = this.marketOI[date];
                                if (!data) return '';
                                return `نمادهای معتبر: ${data.filteredSymbols} از ${data.totalSymbols}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        stacked: false,
                        grid: { color: 'rgba(107,114,128,0.08)' },
                        ticks: {
                            font: { size: displayDates.length > 15 ? 10 : 12 },
                            color: '#6B7280',
                            maxRotation: 45,
                            minRotation: displayDates.length > 10 ? 45 : 0
                        }
                    },
                    y: {
                        grid: { color: 'rgba(107,114,128,0.08)' },
                        ticks: {
                            font: { size: 11 },
                            color: '#6B7280',
                            callback: value => value.toFixed(2)
                        },
                        title: {
                            display: true,
                            text: 'Open Interest (میانگین وزنی)',
                            font: { size: 13 }
                        }
                    }
                }
            }
        });
    }

    updateStats() {
        const displayDates = this.getDisplayDates();
        if (displayDates.length === 0) return;

        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const previousDate = displayDates.length > 1
            ? displayDates[displayDates.length - 2]
            : firstDate;

        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];
        const previousOI = this.marketOI[previousDate];

        if (!lastOI || !firstOI) return;

        const calcChange = (latest, baseline) => ((latest - baseline) / Math.abs(baseline || 1)) * 100;

        document.getElementById('buyOI').textContent = lastOI.buyOI.toFixed(3);
        const buyChangeDaily = previousOI ? calcChange(lastOI.buyOI, previousOI.buyOI) : 0;
        const buyChangePeriod = calcChange(lastOI.buyOI, firstOI.buyOI);
        document.getElementById('buyChange').textContent = `${buyChangePeriod >= 0 ? '📈' : '📉'} ${Math.abs(buyChangePeriod).toFixed(1)}%`;
        document.getElementById('buyChange').className = `stat-change ${buyChangePeriod >= 0 ? 'positive' : 'negative'}`;
        document.getElementById('buyInfo').textContent = `${this.formatDate(lastDate)} | تغییر روزانه ${buyChangeDaily.toFixed(1)}%`;

        document.getElementById('sellOI').textContent = lastOI.sellOI.toFixed(3);
        const sellChangeDaily = previousOI ? calcChange(lastOI.sellOI, previousOI.sellOI) : 0;
        const sellChangePeriod = calcChange(lastOI.sellOI, firstOI.sellOI);
        document.getElementById('sellChange').textContent = `${sellChangePeriod <= 0 ? '📈' : '📉'} ${Math.abs(sellChangePeriod).toFixed(1)}%`;
        document.getElementById('sellChange').className = `stat-change ${sellChangePeriod <= 0 ? 'positive' : 'negative'}`;
        document.getElementById('sellInfo').textContent = `${this.formatDate(lastDate)} | تغییر روزانه ${sellChangeDaily.toFixed(1)}%`;

        document.getElementById('netOI').textContent = lastOI.netOI.toFixed(3);
        const netChangeDaily = previousOI ? calcChange(lastOI.netOI, previousOI.netOI) : 0;
        const netChangePeriod = calcChange(lastOI.netOI, firstOI.netOI);
        document.getElementById('netChange').textContent = `${netChangePeriod >= 0 ? '📈' : '📉'} ${Math.abs(netChangePeriod).toFixed(1)}%`;
        document.getElementById('netChange').className = `stat-change ${lastOI.netOI >= 0 ? 'positive' : 'negative'}`;
        document.getElementById('netInfo').textContent = `${this.formatDate(lastDate)} | تغییر روزانه ${netChangeDaily.toFixed(1)}%`;

        const trend = this.analyzeTrend(displayDates);
        document.getElementById('trend').textContent = trend.text;
        document.getElementById('trend').className = `stat-value ${trend.class}`;
        document.getElementById('trendInfo').textContent = `بر اساس ${displayDates.length} روز`;
    }

    addTooltips() {
        const displayDates = this.getDisplayDates();
        if (displayDates.length === 0) return;

        const lastDate = displayDates[displayDates.length - 1];
        const firstDate = displayDates[0];
        const previousDate = displayDates.length > 1
            ? displayDates[displayDates.length - 2]
            : firstDate;

        const lastOI = this.marketOI[lastDate];
        const firstOI = this.marketOI[firstDate];
        const previousOI = this.marketOI[previousDate];
        if (!lastOI || !firstOI) return;

        const calcChange = (latest, base) => ((latest - base) / Math.abs(base || 1)) * 100;

        const statCards = document.querySelectorAll('.stat-card');

        if (statCards[0]) {
            const buyChangeDay = previousOI ? calcChange(lastOI.buyOI, previousOI.buyOI) : 0;
            const buyChangePeriod = calcChange(lastOI.buyOI, firstOI.buyOI);
            statCards[0].title =
                `📊 راهنمای OI خرید:\n` +
                `• مقدار فعلی: ${lastOI.buyOI.toFixed(3)}\n` +
                `• تغییر روزانه: ${buyChangeDay.toFixed(1)}%\n` +
                `• تغییر ${displayDates.length} روزه: ${buyChangePeriod.toFixed(1)}%\n\n` +
                `✅ منفی = پول هوشمند خریدار\n❌ مثبت = پول هوشمند فروشنده`;
        }

        if (statCards[1]) {
            const sellChangeDay = previousOI ? calcChange(lastOI.sellOI, previousOI.sellOI) : 0;
            const sellChangePeriod = calcChange(lastOI.sellOI, firstOI.sellOI);
            statCards[1].title =
                `📊 راهنمای OI فروش:\n` +
                `• مقدار فعلی: ${lastOI.sellOI.toFixed(3)}\n` +
                `• تغییر روزانه: ${sellChangeDay.toFixed(1)}%\n` +
                `• تغییر ${displayDates.length} روزه: ${sellChangePeriod.toFixed(1)}%\n\n` +
                `✅ مثبت = حقیقی‌ها نمی‌فروشند\n❌ منفی = فشار فروش حقیقی‌ها`;
        }

        if (statCards[2]) {
            const netChangeDay = previousOI ? calcChange(lastOI.netOI, previousOI.netOI) : 0;
            const netChangePeriod = calcChange(lastOI.netOI, firstOI.netOI);
            statCards[2].title =
                `📊 راهنمای خالص OI:\n` +
                `• مقدار فعلی: ${lastOI.netOI.toFixed(3)}\n` +
                `• تغییر روزانه: ${netChangeDay.toFixed(1)}%\n` +
                `• تغییر ${displayDates.length} روزه: ${netChangePeriod.toFixed(1)}%\n\n` +
                `✅ منفی = غالب بودن فشار خرید\n❌ مثبت = غالب بودن فشار فروش`;
        }
    }

    analyzeTrend(displayDates) {
        const values = displayDates.map(d => this.marketOI[d]?.netOI ?? 0);
        const lastValue = values[values.length - 1];
        const avgValue = values.reduce((a, b) => a + b, 0) / values.length;

        let trendSlope = 0;
        if (values.length > 1) {
            const half = Math.floor(values.length / 2);
            const avgFirst = values.slice(0, half).reduce((a, b) => a + b, 0) / half;
            const avgSecond = values.slice(half).reduce((a, b) => a + b, 0) / (values.length - half);
            trendSlope = avgSecond - avgFirst;
        }

        if (lastValue > 0.05 && trendSlope > 0.02) return { text: '🚀 صعودی قوی', class: 'positive' };
        if (lastValue > 0 || (avgValue > 0 && trendSlope > 0)) return { text: '📈 صعودی', class: 'positive' };
        if (Math.abs(lastValue) < 0.02 && Math.abs(trendSlope) < 0.01) return { text: '➖ خنثی', class: '' };
        if (lastValue < -0.05 && trendSlope < -0.02) return { text: '💥 نزولی شدید', class: 'negative' };
        return { text: '📉 نزولی', class: 'negative' };
    }

    formatDate(dateStr) {
        if (dateStr?.length === 8) return `${dateStr.slice(4, 6)}/${dateStr.slice(6, 8)}`;
        return dateStr;
    }
}

// کلاس مدیریت نمای تک‌نماد و جدول
class SymbolOIManager {
    constructor(marketAnalysis) {
        this.analysis = marketAnalysis;
        this.symbolMap = new Map();
        this.filteredSymbols = [];
        this.currentSort = { key: null, direction: null };
        this.selectedSymbol = null;
        this.singleChart = null;
        this.topVolumeChart = null;
        this.maPeriod = 3;
    }

    init() {
        this.buildSymbolMap();
        this.bindControls();
        this.renderTable();
        this.renderTopVolumeChart();
    }

    buildSymbolMap() {
        this.symbolMap.clear();

        this.analysis.dates.forEach(date => {
            const dayData = this.analysis.data[date] ?? [];
            dayData.forEach(item => {
                if (!item) return;
                const symbol = item.symbol;
                if (!symbol) return;

                if (!this.symbolMap.has(symbol)) {
                    this.symbolMap.set(symbol, new Map());
                }
                this.symbolMap.get(symbol).set(date, item);
            });
        });

        this.filteredSymbols = Array.from(this.symbolMap.keys()).sort((a, b) => a.localeCompare(b, 'fa'));
    }

    bindControls() {
        const searchInput = document.getElementById('symbolSearch');
        const maSelect = document.getElementById('maPeriodSelect');
        const table = document.getElementById('symbolTable');
        const refreshBtn = document.getElementById('refreshSymbols');

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                const query = searchInput.value.trim();
                this.filterSymbols(query);
                this.renderTable();
            });
        }

        if (maSelect) {
            this.maPeriod = Number(maSelect.value);
            maSelect.addEventListener('change', () => {
                this.maPeriod = Number(maSelect.value);
                if (this.selectedSymbol) this.renderSingleSymbolChart(this.selectedSymbol);
            });
        }

        if (table) {
            table.addEventListener('click', event => {
                const header = event.target.closest('th[data-sort-key]');
                const row = event.target.closest('tr[data-symbol]');
                if (header) {
                    this.sortBy(header.getAttribute('data-sort-key'));
                } else if (row) {
                    const { symbol } = row.dataset;
                    this.selectSymbol(symbol);
                }
            });
        }

        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                window.location.reload();
            });
        }

        const pmHeader = document.querySelector('th[data-sort-key="pm_ratio"]');
        if (pmHeader) pmHeader.title = 'نسب پولی که معامله گران پرداخت کرده اند به قیمت سهم';

        const diffHeader = document.querySelector('th[data-sort-key="diff_3month"]');
        if (diffHeader) diffHeader.title = 'درصد اختلاف سه ماهه (بدون تعدیل)';

        const riskHeader = document.querySelector('th[data-sort-key="risk"]');
        if (riskHeader) riskHeader.title = 'اختلاف قیمت از اولین کف ( بدون تعدیل )';
    }

    filterSymbols(query) {
        if (!query) {
            this.filteredSymbols = Array.from(this.symbolMap.keys()).sort((a, b) => a.localeCompare(b, 'fa'));
            return;
        }
        const normalized = query.toLowerCase();
        this.filteredSymbols = Array.from(this.symbolMap.keys())
            .filter(sym => sym.toLowerCase().includes(normalized))
            .sort((a, b) => a.localeCompare(b, 'fa'));
    }

    sortBy(key) {
        const { currentSort } = this;
        const direction = currentSort.key === key && currentSort.direction === 'asc' ? 'desc' : 'asc';
        this.currentSort = { key, direction };

        this.filteredSymbols.sort((a, b) => {
            const aValue = this.getAggregateValue(a, key);
            const bValue = this.getAggregateValue(b, key);
            if (typeof aValue === 'string') {
                return direction === 'asc'
                    ? aValue.localeCompare(bValue, 'fa')
                    : bValue.localeCompare(aValue, 'fa');
            }
            return direction === 'asc' ? aValue - bValue : bValue - aValue;
        });

        this.renderTable();
    }

    getAggregateValue(symbol, key) {
        if (key === 'symbol') return symbol;
        const dates = Array.from(this.symbolMap.get(symbol)?.keys() ?? []);
        if (dates.length === 0) return 0;

        const recentDates = dates.slice(-6);
        const values = recentDates
            .map(date => this.symbolMap.get(symbol)?.get(date)?.[key])
            .map(v => Number(v) || 0);

        const average = values.reduce((sum, val) => sum + val, 0) / values.length;
        return Number.isFinite(average) ? average : 0;
    }

    renderTable() {
        const table = document.getElementById('symbolTable');
        const body = table?.querySelector('tbody');
        if (!table || !body) return;

        body.innerHTML = '';

        if (this.filteredSymbols.length === 0) {
            body.innerHTML = `<tr><td colspan="6" class="empty-row">هیچ نمادی مطابق جستجو یافت نشد.</td></tr>`;
            document.getElementById('symbolCountInfo').textContent = '۰ نماد';
            return;
        }

        const fragment = document.createDocumentFragment();
        this.filteredSymbols.forEach(symbol => {
            const row = document.createElement('tr');
            row.dataset.symbol = symbol;
            if (symbol === this.selectedSymbol) row.classList.add('selected-row');

            const latestData = this.getLatestSymbolData(symbol);
            row.innerHTML = `
                <td>${symbol}</td>
                <td>${this.formatNumber(latestData?.pm_ratio)}</td>
                <td>${this.formatNumber(latestData?.diff_3month)}</td>
                <td>${this.formatNumber(latestData?.risk)}</td>
                <td>${this.formatNumber(latestData?.volume_7days)}</td>
                <td>${this.formatNumber(latestData?.monthly_volume)}</td>
            `;
            fragment.appendChild(row);
        });

        body.appendChild(fragment);
        document.getElementById('symbolCountInfo').textContent = `${this.filteredSymbols.length} نماد`;

        const headers = table.querySelectorAll('th[data-sort-key]');
        headers.forEach(header => {
            header.classList.remove('sorted-asc', 'sorted-desc');
            if (header.getAttribute('data-sort-key') === this.currentSort.key) {
                header.classList.add(this.currentSort.direction === 'asc' ? 'sorted-asc' : 'sorted-desc');
            }
        });
    }

    formatNumber(value) {
        if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
        return Number(value).toFixed(2);
    }

    getLatestSymbolData(symbol) {
        const map = this.symbolMap.get(symbol);
        if (!map || map.size === 0) return null;
        const dates = Array.from(map.keys()).sort();
        return map.get(dates[dates.length - 1]);
    }

    selectSymbol(symbol) {
        if (!this.symbolMap.has(symbol)) return;
        this.selectedSymbol = symbol;
        this.renderTable();
        this.renderSingleSymbolChart(symbol);
    }

    renderSingleSymbolChart(symbol) {
        const chartCanvas = document.getElementById('singleSymbolChart');
        if (!chartCanvas) return;

        const dataMap = this.symbolMap.get(symbol);
        if (!dataMap || dataMap.size === 0) return;

        const allDates = this.analysis.dates.slice(-6);
        const labels = allDates.map(d => this.analysis.formatDate(d));

        const buyData = [];
        const sellData = [];
        const netData = [];

        allDates.forEach(date => {
            const record = dataMap.get(date);
            if (!record) {
                buyData.push(0);
                sellData.push(0);
                netData.push(0);
                return;
            }

            const weight = Number(record.volume_7days) || 0;
            const buyRatio = Number(record.buy_ratio) || 0;
            const sellRatio = Number(record.sell_ratio) || 0;

            const buyOI = buyRatio < 1
                ? (1 - buyRatio) * weight
                : -(buyRatio - 1) * weight;

            const sellOI = sellRatio > 1
                ? (sellRatio - 1) * weight
                : -(1 - sellRatio) * weight;

            const totalWeight = weight || 1;

            buyData.push(buyOI / totalWeight);
            sellData.push(sellOI / totalWeight);
            netData.push((buyOI + sellOI) / totalWeight);
        });

        const trendData = this.analysis.calculateMovingAverage(netData, this.maPeriod);
        const pointColors = netData.map(value => (
            value < 0 ? 'rgba(34, 197, 94, 1)' : 'rgba(239, 68, 68, 1)'
        ));

        if (this.singleChart) this.singleChart.destroy();

        const ctx = chartCanvas.getContext('2d');
        this.singleChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyData,
                        backgroundColor: 'rgba(34, 197, 94, 0.65)',
                        borderColor: 'rgba(34, 197, 94, 1)',
                        borderWidth: 2,
                        borderRadius: 6,
                        barPercentage: 0.4,
                        order: 1
                    },
                    {
                        label: 'OI فروش',
                        data: sellData,
                        backgroundColor: 'rgba(239, 68, 68, 0.65)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 2,
                        borderRadius: 6,
                        barPercentage: 0.4,
                        order: 1
                    },
                    {
                        label: 'خالص OI',
                        data: netData,
                        type: 'line',
                        borderColor: 'rgba(251, 191, 36, 1)',
                        backgroundColor: 'rgba(251, 191, 36, 0.08)',
                        borderWidth: 3,
                        pointRadius: 5,
                        pointBackgroundColor: pointColors,
                        pointBorderColor: pointColors,
                        tension: 0.25,
                        order: 2
                    },
                    {
                        label: `MA ${this.maPeriod}`,
                        data: trendData,
                        type: 'line',
                        borderColor: 'rgba(107, 114, 128, 0.9)',
                        borderWidth: 2,
                        borderDash: [6, 6],
                        pointRadius: 0,
                        tension: 0.2,
                        fill: false,
                        order: 3
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            font: { size: 12 },
                            usePointStyle: true
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        padding: 12,
                        cornerRadius: 8,
                        titleFont: { weight: 'bold', size: 13 },
                        callbacks: {
                            label: context => {
                                const { dataset, raw } = context;
                                return `${dataset.label}: ${Number(raw).toFixed(2)}`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { font: { size: 11 }, color: '#6B7280' }
                    },
                    y: {
                        grid: { color: 'rgba(107,114,128,0.08)' },
                        ticks: {
                            font: { size: 11 },
                            color: '#6B7280',
                            callback: value => value.toFixed(2)
                        }
                    }
                }
            }
        });

        document.getElementById('symbolChartTitle').textContent = `نمودار OI نماد ${symbol}`;
        document.getElementById('symbolChartSubtitle').textContent = `دورهٔ MA: ${this.maPeriod} روزه | آخرین تاریخ: ${labels[labels.length - 1]}`;
    }

    renderTopVolumeChart() {
        const canvas = document.getElementById('topVolumeChart');
        if (!canvas || !this.analysis.lastSuccessfulDate) return;

        const date = this.analysis.lastSuccessfulDate;
        const data = (this.analysis.data[date] ?? [])
            .filter(item => item && Number(item.volume_7days) > 0)
            .sort((a, b) => Number(b.volume_7days) - Number(a.volume_7days))
            .slice(0, 10);

        const labels = data.map(item => item.symbol);
        const buyBars = [];
        const sellBars = [];

        data.forEach(item => {
            const weight = Number(item.volume_7days) || 0;
            const buyRatio = Number(item.buy_ratio) || 0;
            const sellRatio = Number(item.sell_ratio) || 0;

            const buyOI = buyRatio < 1
                ? (1 - buyRatio) * weight
                : -(buyRatio - 1) * weight;

            const sellOI = sellRatio > 1
                ? (sellRatio - 1) * weight
                : -(1 - sellRatio) * weight;

            const totalWeight = weight || 1;
            buyBars.push(buyOI / totalWeight);
            sellBars.push(sellOI / totalWeight);
        });

        if (this.topVolumeChart) this.topVolumeChart.destroy();

        const ctx = canvas.getContext('2d');
        this.topVolumeChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'OI خرید',
                        data: buyBars,
                        backgroundColor: 'rgba(34, 197, 94, 0.65)',
                        borderColor: 'rgba(34, 197, 94, 1)',
                        borderWidth: 1,
                        borderRadius: 6,
                        order: 1,
                        barPercentage: 0.5,
                        categoryPercentage: 0.7
                    },
                    {
                        label: 'OI فروش',
                        data: sellBars,
                        backgroundColor: 'rgba(239, 68, 68, 0.65)',
                        borderColor: 'rgba(239, 68, 68, 1)',
                        borderWidth: 1,
                        borderRadius: 6,
                        order: 1,
                        barPercentage: 0.5,
                        categoryPercentage: 0.7
                    }
                ]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                        labels: { font: { size: 12 }, usePointStyle: true }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.92)',
                        callbacks: {
                            label: context => `${context.dataset.label}: ${Number(context.raw).toFixed(2)}`
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(107,114,128,0.08)' },
                        ticks: {
                            font: { size: 11 },
                            color: '#6B7280',
                            callback: value => Number(value).toFixed(2)
                        }
                    },
                    y: {
                        grid: { display: false },
                        ticks: { font: { size: 11 }, color: '#6B7280' }
                    }
                }
            }
        });

        document.getElementById('topVolumeDate').textContent = `تاریخ: ${this.analysis.formatDate(date)}`;
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 شروع تحلیل داده‌ها...');
    const analysis = new MarketOIAnalysis();
    await analysis.init();
    const symbolManager = new SymbolOIManager(analysis);
    symbolManager.init();
});
