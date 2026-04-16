/**
 * 三牌阵管理器
 * 管理过去、现在、未来三张牌的抽取和展示
 */
class SpreadManager {
    /**
     * @param {THREE.Scene} scene - Three.js场景
     * @param {CardManager} cardManager - 卡牌管理器
     */
    constructor(scene, cardManager) {
        this.scene = scene;
        this.cardManager = cardManager;
        this.clock = new THREE.Clock();
        
        this.spreadCards = [];
        this.currentCardIndex = 0;
        this.isSpreadComplete = false;
        this.isSpreadConfirmed = false;
        
        this.cardPositions = [
            new THREE.Vector3(-2.5, 0, 4),
            new THREE.Vector3(0, 0, 4),
            new THREE.Vector3(2.5, 0, 4)
        ];
        
        this.cardLabels = ['过去', '现在', '未来'];
    }

    /**
     * 初始化三牌阵
     * @returns {Promise<void>}
     */
    async initSpread() {
        this.clearSpread();
        this.currentCardIndex = 0;
        this.isSpreadComplete = false;
        this.isSpreadConfirmed = false;
        this.spreadCards = [];
        
        await this.drawNextCard();
    }

    /**
     * 抽取下一张卡牌
     * @returns {Promise<boolean>} 是否完成所有抽取
     */
    async drawNextCard() {
        if (this.currentCardIndex >= 3) {
            this.isSpreadComplete = true;
            return true;
        }
        
        const card = await this.cardManager.drawCard();
        if (!card) {
            return false;
        }
        
        const cardMesh = this.createSpreadCardMesh(card);
        cardMesh.position.copy(this.getCardStartPosition());
        cardMesh.visible = true;
        
        this.spreadCards.push({
            card: card,
            mesh: cardMesh,
            label: this.cardLabels[this.currentCardIndex],
            isFlipped: false
        });
        
        await this.animateCardToPosition(cardMesh, this.cardPositions[this.currentCardIndex]);
        this.currentCardIndex++;
        
        if (this.currentCardIndex >= 3) {
            this.isSpreadComplete = true;
        }
        
        return this.currentCardIndex >= 3;
    }

    /**
     * 获取卡牌起始位置（从牌堆位置开始）
     * @returns {THREE.Vector3}
     */
    getCardStartPosition() {
        return new THREE.Vector3(0, 0, 0);
    }

    /**
     * 创建三牌阵中的卡牌网格
     * @param {Object} card - 卡牌数据
     * @returns {THREE.Mesh}
     */
    createSpreadCardMesh(card) {
        const geometry = new THREE.BoxGeometry(1.8, 2.7, 0.02);
        const backTexture = this.cardManager.backTexture || this.cardManager.placeholderTexture;
        
        const materials = [
            new THREE.MeshStandardMaterial({ color: 0x333333 }),
            new THREE.MeshStandardMaterial({ color: 0x333333 }),
            new THREE.MeshStandardMaterial({ color: 0x333333 }),
            new THREE.MeshStandardMaterial({ color: 0x333333 }),
            new THREE.MeshStandardMaterial({ 
                map: backTexture,
                roughness: 0.5,
                metalness: 0.1
            }),
            new THREE.MeshStandardMaterial({ 
                map: card.frontTexture,
                roughness: 0.5,
                metalness: 0.1
            })
        ];
        
        const mesh = new THREE.Mesh(geometry, materials);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.isReversed = card.orientation === 'reversed';
        mesh.userData.showingBack = true;
        
        this.scene.add(mesh);
        return mesh;
    }

    /**
     * 动画移动卡牌到目标位置
     * @param {THREE.Mesh} mesh - 卡牌网格
     * @param {THREE.Vector3} targetPosition - 目标位置
     * @returns {Promise<void>}
     */
    animateCardToPosition(mesh, targetPosition) {
        return new Promise((resolve) => {
            const duration = 0.6;
            const startPosition = mesh.position.clone();
            const startTime = this.clock.getElapsedTime();
            
            const animate = () => {
                const elapsed = this.clock.getElapsedTime() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                
                mesh.position.lerpVectors(startPosition, targetPosition, eased);
                
                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    resolve();
                }
            };
            
            animate();
        });
    }

    /**
     * 翻转指定位置的卡牌
     * @param {number} index - 卡牌索引
     * @returns {Promise<void>}
     */
    async flipCard(index) {
        if (index < 0 || index >= this.spreadCards.length) return;
        
        const cardData = this.spreadCards[index];
        if (cardData.isFlipped) return;
        
        await this.flipCardAnimation(cardData.mesh);
        cardData.isFlipped = true;
        
        if (cardData.mesh.userData.isReversed) {
            cardData.mesh.rotation.z = Math.PI;
        }
    }

    /**
     * 翻转所有卡牌
     * @returns {Promise<void>}
     */
    async flipAllCards() {
        for (let i = 0; i < this.spreadCards.length; i++) {
            await this.flipCard(i);
        }
    }

    /**
     * 卡牌翻转动画
     * @param {THREE.Mesh} mesh - 卡牌网格
     * @returns {Promise<void>}
     */
    flipCardAnimation(mesh) {
        return new Promise((resolve) => {
            const duration = 0.6;
            const startRotation = mesh.rotation.y;
            const targetRotation = Math.PI;
            const startTime = this.clock.getElapsedTime();
            
            const animate = () => {
                const elapsed = this.clock.getElapsedTime() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                
                mesh.rotation.y = startRotation + (targetRotation - startRotation) * eased;
                
                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    mesh.userData.showingBack = false;
                    resolve();
                }
            };
            
            animate();
        });
    }

    /**
     * 确认三牌阵并获取数据
     * @returns {Object} 三牌阵数据
     */
    confirmSpread() {
        this.isSpreadConfirmed = true;
        
        return {
            type: 'three-card-spread',
            timestamp: Date.now(),
            cards: this.spreadCards.map((cardData, index) => ({
                ...cardData.card,
                position: this.cardLabels[index],
                index: index
            }))
        };
    }

    /**
     * 清除三牌阵
     */
    clearSpread() {
        this.spreadCards.forEach(cardData => {
            if (cardData.mesh) {
                this.scene.remove(cardData.mesh);
                cardData.mesh.geometry.dispose();
                if (Array.isArray(cardData.mesh.material)) {
                    cardData.mesh.material.forEach(m => m.dispose());
                }
            }
        });
        this.spreadCards = [];
        this.currentCardIndex = 0;
        this.isSpreadComplete = false;
        this.isSpreadConfirmed = false;
    }

    /**
     * 获取当前卡牌网格（用于射线检测）
     * @returns {THREE.Mesh|null}
     */
    getCurrentCardMesh() {
        if (this.spreadCards.length === 0) return null;
        return this.spreadCards[this.spreadCards.length - 1].mesh;
    }

    /**
     * 获取所有卡牌网格
     * @returns {THREE.Mesh[]}
     */
    getAllCardMeshes() {
        return this.spreadCards.map(cardData => cardData.mesh);
    }

    /**
     * 检查是否可以抽取下一张
     * @returns {boolean}
     */
    canDrawNext() {
        return this.currentCardIndex < 3 && !this.isSpreadComplete;
    }

    /**
     * 获取当前抽取进度文本
     * @returns {string}
     */
    getProgressText() {
        if (this.isSpreadComplete) {
            return '点击确认牌阵';
        }
        return `抽取第 ${this.currentCardIndex + 1} 张 - ${this.cardLabels[this.currentCardIndex]}`;
    }

    /**
     * 释放资源
     */
    dispose() {
        this.clearSpread();
    }
}
