/**
 * 三牌阵模式管理器
 * 分别代表过去、现在、未来三张牌的抽取、展示和确认逻辑
 */
class ThreeCardSpread {
    /**
     * @param {THREE.Scene} scene - Three.js场景对象
     * @param {CardManager} cardManager - 卡牌管理器实例
     */
    constructor(scene, cardManager) {
        this.scene = scene;
        this.cardManager = cardManager;
        
        /** @type {Array<{card: Object, mesh: THREE.Mesh|null, position: THREE.Vector3}>} 三张牌数据，索引0:过去, 1:现在, 2:未来 */
        this.cards = [];
        
        /** @type {number} 当前抽取到第几张牌，0-2 */
        this.currentDrawIndex = 0;
        
        /** @type {boolean} 是否处于三牌阵模式 */
        this.isActive = false;
        
        /** @type {boolean} 是否所有三张牌都已抽取完成 */
        this.isAllDrawn = false;
        
        /** @type {boolean} 是否已经确认整个牌阵 */
        this.isConfirmed = false;
        
        /** 三张牌的位置：左(过去)、中(现在)、右(未来) */
        this.cardPositions = [
            new THREE.Vector3(-3, 0, 0), // 过去
            new THREE.Vector3(0, 0, 0),  // 现在
            new THREE.Vector3(3, 0, 0)   // 未来
        ];
        
        /** 三张牌展示时的位置（移向相机） */
        this.showPositions = [
            new THREE.Vector3(-3, 0, 4), // 过去
            new THREE.Vector3(0, 0, 4),  // 现在
            new THREE.Vector3(3, 0, 4)   // 未来
        ];
    }

    /**
     * 初始化三牌阵模式
     * @returns {void}
     */
    init() {
        this.isActive = true;
        this.isAllDrawn = false;
        this.isConfirmed = false;
        this.currentDrawIndex = 0;
        this.cards = [
            { card: null, mesh: null, position: this.cardPositions[0] },
            { card: null, mesh: null, position: this.cardPositions[1] },
            { card: null, mesh: null, position: this.cardPositions[2] }
        ];
    }

    /**
     * 抽取下一张牌
     * @returns {Promise<Object|null>} 抽取的卡牌对象，无可用牌时返回null
     */
    async drawNextCard() {
        if (!this.isActive || this.currentDrawIndex >= 3 || this.isConfirmed) {
            return null;
        }

        const card = await this.cardManager.drawCard();
        if (!card) {
            return null;
        }

        const currentCardData = this.cards[this.currentDrawIndex];
        currentCardData.card = card;
        
        // 创建卡牌网格
        const mesh = this.cardManager.createCardMesh(card, true);
        mesh.position.copy(currentCardData.position);
        currentCardData.mesh = mesh;
        
        // 添加浮动动画
        this._addCardFloatAnimation(mesh, this.currentDrawIndex);
        
        this.currentDrawIndex++;
        
        // 检查是否三张都抽完
        if (this.currentDrawIndex >= 3) {
            this.isAllDrawn = true;
        }

        return card;
    }

    /**
     * 为卡牌添加浮动动画
     * @private
     * @param {THREE.Mesh} mesh - 卡牌网格
     * @param {number} index - 卡牌索引
     * @returns {void}
     */
    _addCardFloatAnimation(mesh, index) {
        const startY = mesh.position.y;
        const timeOffset = index * 0.3; // 每张牌动画错开
        
        const animate = () => {
            if (!this.isActive || !mesh || this.isConfirmed) return;
            
            const time = this.cardManager.clock ? 
                this.cardManager.clock.getElapsedTime() : 
                Date.now() * 0.001;
            
            mesh.position.y = startY + Math.sin(time * 2 + timeOffset) * 0.1;
            mesh.rotation.y = Math.sin(time * 0.5 + timeOffset) * 0.05;
            
            requestAnimationFrame(animate);
        };
        
        animate();
    }

    /**
     * 翻转当前抽取的卡牌（单张确认时使用）
     * @returns {Promise<boolean>} 翻转是否成功
     */
    async flipCurrentCard() {
        if (this.currentDrawIndex === 0 || this.isConfirmed) {
            return false;
        }

        const cardData = this.cards[this.currentDrawIndex - 1];
        if (!cardData || !cardData.mesh) {
            return false;
        }

        return new Promise((resolve) => {
            const mesh = cardData.mesh;
            const targetRotation = Math.PI;
            const duration = 0.8;
            const startRotation = mesh.rotation.y;
            const startTime = Date.now() * 0.001;

            const animate = () => {
                const elapsed = Date.now() * 0.001 - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);

                mesh.rotation.y = startRotation + (targetRotation - startRotation) * eased;

                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    // 应用逆位旋转
                    if (cardData.card.orientation === 'reversed') {
                        mesh.rotation.z = Math.PI;
                    }
                    resolve(true);
                }
            };

            animate();
        });
    }

    /**
     * 翻转所有三张牌
     * @returns {Promise<boolean>} 翻转是否成功
     */
    async flipAllCards() {
        if (!this.isAllDrawn || this.isConfirmed) {
            return false;
        }

        const flipPromises = this.cards.map((cardData, index) => {
            return new Promise((resolve) => {
                if (!cardData.mesh) {
                    resolve(false);
                    return;
                }

                const mesh = cardData.mesh;
                const targetRotation = Math.PI;
                const duration = 0.8;
                const startRotation = mesh.rotation.y;
                const startTime = Date.now() * 0.001;
                const delay = index * 0.2; // 依次翻转，错开时间

                const animate = () => {
                    const elapsed = Date.now() * 0.001 - startTime - delay;
                    if (elapsed < 0) {
                        requestAnimationFrame(animate);
                        return;
                    }

                    const progress = Math.min(elapsed / duration, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);

                    mesh.rotation.y = startRotation + (targetRotation - startRotation) * eased;

                    if (progress < 1) {
                        requestAnimationFrame(animate);
                    } else {
                        // 应用逆位旋转
                        if (cardData.card.orientation === 'reversed') {
                            mesh.rotation.z = Math.PI;
                        }
                        resolve(true);
                    }
                };

                setTimeout(() => animate(), delay * 1000);
            });
        });

        await Promise.all(flipPromises);
        return true;
    }

    /**
     * 将三张牌整体移向展示位置
     * @returns {Promise<boolean>} 移动是否成功
     */
    async moveAllToShowPosition() {
        if (!this.isAllDrawn || this.isConfirmed) {
            return false;
        }

        const movePromises = this.cards.map((cardData, index) => {
            return new Promise((resolve) => {
                if (!cardData.mesh) {
                    resolve(false);
                    return;
                }

                const mesh = cardData.mesh;
                const startPosition = mesh.position.clone();
                const targetPosition = this.showPositions[index];
                const duration = 0.5;
                const startTime = Date.now() * 0.001;

                const animate = () => {
                    const elapsed = Date.now() * 0.001 - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    const eased = 1 - Math.pow(1 - progress, 3);

                    mesh.position.lerpVectors(startPosition, targetPosition, eased);

                    if (progress < 1) {
                        requestAnimationFrame(animate);
                    } else {
                        resolve(true);
                    }
                };

                animate();
            });
        });

        await Promise.all(movePromises);
        return true;
    }

    /**
     * 确认整个三牌阵
     * @returns {Promise<Array<Object>|null>} 三张牌的数组，确认失败返回null
     */
    async confirmSpread() {
        if (!this.isAllDrawn || this.isConfirmed) {
            return null;
        }

        this.isConfirmed = true;

        // 返回三张牌数据
        return this.cards.map(cardData => cardData.card);
    }

    /**
     * 清理三牌阵相关资源
     * @returns {void}
     */
    cleanup() {
        // 移除所有卡牌网格
        this.cards.forEach(cardData => {
            if (cardData.mesh) {
                this.scene.remove(cardData.mesh);
            }
        });

        this.isActive = false;
        this.isAllDrawn = false;
        this.isConfirmed = false;
        this.currentDrawIndex = 0;
        this.cards = [];
    }

    /**
     * 获取当前抽取进度
     * @returns {{current: number, total: number, isCompleted: boolean}} 进度信息
     */
    getProgress() {
        return {
            current: this.currentDrawIndex,
            total: 3,
            isCompleted: this.isAllDrawn
        };
    }

    /**
     * 获取当前正在操作的卡牌
     * @returns {Object|null} 当前卡牌数据
     */
    getCurrentCard() {
        if (this.currentDrawIndex === 0) {
            return null;
        }
        return this.cards[this.currentDrawIndex - 1]?.card || null;
    }

    /**
     * 获取所有卡牌数据
     * @returns {Array<Object|null>} 三张牌数组
     */
    getAllCards() {
        return this.cards.map(cardData => cardData.card);
    }
}
