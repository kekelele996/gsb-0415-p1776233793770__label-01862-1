/**
 * 三牌阵模式 - 代表过去、现在、未来
 */
class ThreeCardSpread {
    /**
     * @param {THREE.Scene} scene - Three.js场景
     * @param {CardManager} cardManager - 卡牌管理器实例
     */
    constructor(scene, cardManager) {
        this.scene = scene;
        this.cardManager = cardManager;
        
        this.spreadCards = [];
        this.cardMeshes = [];
        this.currentCardIndex = 0;
        this.isSpreadComplete = false;
        this.isConfirming = false;
        
        this.cardSpacing = 2.5;
        this.baseZPosition = 3;
        this.positions = [
            new THREE.Vector3(-this.cardSpacing, 0, this.baseZPosition),
            new THREE.Vector3(0, 0, this.baseZPosition),
            new THREE.Vector3(this.cardSpacing, 0, this.baseZPosition)
        ];
        this.labels = ['过去', '现在', '未来'];
    }

    /**
     * 初始化三牌阵
     * @returns {Promise<void>}
     */
    async init() {
        this.reset();
        await this.prepareNextCardInSpread();
    }

    /**
     * 重置三牌阵
     * @returns {void}
     */
    reset() {
        this.cardMeshes.forEach(mesh => {
            if (mesh) {
                this.scene.remove(mesh);
                mesh.geometry.dispose();
                if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(m => m.dispose());
                } else {
                    mesh.material.dispose();
                }
            }
        });
        
        this.spreadCards = [];
        this.cardMeshes = [];
        this.currentCardIndex = 0;
        this.isSpreadComplete = false;
        this.isConfirming = false;
    }

    /**
     * 准备阵列中的下一张卡牌
     * @returns {Promise<void>}
     */
    async prepareNextCardInSpread() {
        if (this.currentCardIndex >= 3) {
            this.isSpreadComplete = true;
            return;
        }

        const card = await this.cardManager.drawCard();
        if (!card) {
            throw new Error('卡牌已抽完');
        }

        this.spreadCards.push(card);
        
        const cardMesh = this.createSpreadCardMesh(card, this.currentCardIndex);
        this.cardMeshes.push(cardMesh);
        
        this.animateCardToPosition(cardMesh, this.currentCardIndex);
    }

    /**
     * 创建三牌阵中的卡牌网格
     * @param {Object} card - 卡牌数据
     * @param {number} index - 卡牌在阵列中的索引
     * @returns {THREE.Mesh}
     */
    createSpreadCardMesh(card, index) {
        const geometry = new THREE.BoxGeometry(
            this.cardManager.cardWidth,
            this.cardManager.cardHeight,
            0.02
        );

        const backTexture = card.backTexture || this.cardManager.placeholderTexture;
        const frontTexture = card.frontTexture || this.cardManager.loadingTexture;

        const materials = [
            new THREE.MeshStandardMaterial({ color: 0x333333, transparent: true }),
            new THREE.MeshStandardMaterial({ color: 0x333333, transparent: true }),
            new THREE.MeshStandardMaterial({ color: 0x333333, transparent: true }),
            new THREE.MeshStandardMaterial({ color: 0x333333, transparent: true }),
            new THREE.MeshStandardMaterial({
                map: backTexture,
                roughness: 0.5,
                metalness: 0.1,
                transparent: true
            }),
            new THREE.MeshStandardMaterial({
                map: frontTexture,
                roughness: 0.5,
                metalness: 0.1,
                transparent: true
            })
        ];

        const mesh = new THREE.Mesh(geometry, materials);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.isReversed = card.orientation === 'reversed';
        mesh.userData.showingBack = true;
        mesh.userData.spreadIndex = index;
        mesh.userData.label = this.labels[index];

        const startPos = new THREE.Vector3(0, -2, 0);
        mesh.position.copy(startPos);
        mesh.rotation.y = Math.PI * 2 * index;

        this.scene.add(mesh);
        return mesh;
    }

    /**
     * 动画卡牌到目标位置
     * @param {THREE.Mesh} mesh - 卡牌网格
     * @param {number} index - 索引
     * @returns {Promise<void>}
     */
    animateCardToPosition(mesh, index) {
        return new Promise((resolve) => {
            const targetPos = this.positions[index];
            const duration = 800;
            const startTime = Date.now();
            const startPos = mesh.position.clone();
            const startRotation = mesh.rotation.y;

            const animate = () => {
                const elapsed = Date.now() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);

                mesh.position.lerpVectors(startPos, targetPos, eased);
                mesh.rotation.y = startRotation + (-startRotation) * eased;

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
     * 翻转指定卡牌
     * @param {number} index - 卡牌索引
     * @returns {Promise<void>}
     */
    flipCardAtIndex(index) {
        return new Promise((resolve) => {
            const mesh = this.cardMeshes[index];
            if (!mesh) {
                resolve();
                return;
            }

            const targetRotation = Math.PI;
            const duration = 800;
            const startRotation = mesh.rotation.y;
            const startTime = Date.now();

            const animate = () => {
                const elapsed = Date.now() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);

                mesh.rotation.y = startRotation + (targetRotation - startRotation) * eased;

                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    if (mesh.userData.isReversed) {
                        mesh.rotation.z = Math.PI;
                    }
                    mesh.userData.showingBack = false;
                    resolve();
                }
            };

            animate();
        });
    }

    /**
     * 确认当前卡牌并准备下一张
     * @returns {Promise<boolean>} 是否完成整个阵列
     */
    async confirmCurrentCard() {
        if (this.isSpreadComplete || this.isConfirming) {
            return this.isSpreadComplete;
        }

        this.isConfirming = true;

        await this.flipCardAtIndex(this.currentCardIndex);
        
        this.currentCardIndex++;

        if (this.currentCardIndex >= 3) {
            this.isSpreadComplete = true;
            this.isConfirming = false;
            return true;
        }

        await this.prepareNextCardInSpread();
        this.isConfirming = false;
        return false;
    }

    /**
     * 获取阵列中的所有卡牌
     * @returns {Array<Object>} 卡牌数组
     */
    getSpreadCards() {
        return this.spreadCards.map((card, index) => ({
            ...card,
            spreadLabel: this.labels[index],
            spreadIndex: index
        }));
    }

    /**
     * 获取当前卡牌网格
     * @returns {THREE.Mesh|null}
     */
    getCurrentCardMesh() {
        return this.cardMeshes[this.currentCardIndex] || null;
    }

    /**
     * 获取当前标签
     * @returns {string}
     */
    getCurrentLabel() {
        return this.labels[this.currentCardIndex] || '';
    }

    /**
     * 射线检测命中的卡牌
     * @param {THREE.Raycaster} raycaster - 射线检测器
     * @returns {number|null} 命中的卡牌索引，未命中返回null
     */
    getIntersectedCardIndex(raycaster) {
        for (let i = 0; i < this.cardMeshes.length; i++) {
            const mesh = this.cardMeshes[i];
            if (mesh && mesh.visible) {
                const intersects = raycaster.intersectObject(mesh);
                if (intersects.length > 0) {
                    return i;
                }
            }
        }
        return null;
    }

    /**
     * 高亮指定卡牌
     * @param {number|null} index - 卡牌索引
     * @param {boolean} isHighlighted - 是否高亮
     * @returns {void}
     */
    highlightCard(index, isHighlighted) {
        if (index === null || index < 0 || index >= this.cardMeshes.length) {
            this.cardMeshes.forEach(mesh => {
                if (mesh && mesh.material) {
                    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                    materials.forEach(mat => {
                        if (mat.emissive) {
                            mat.emissive.setHex(0x000000);
                        }
                    });
                }
            });
            return;
        }

        const mesh = this.cardMeshes[index];
        if (mesh && mesh.material) {
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach(mat => {
                if (mat.emissive) {
                    mat.emissive.setHex(isHighlighted ? 0x222244 : 0x000000);
                }
            });
        }
    }

    /**
     * 整组三张统一展示动画
     * 三张牌同时向中间靠拢并稍微放大，营造整体展示效果
     * @returns {Promise<void>}
     */
    animateSpreadShowcase() {
        return new Promise((resolve) => {
            const showcasePositions = [
                new THREE.Vector3(-this.cardSpacing * 0.7, 0.3, this.baseZPosition - 0.5),
                new THREE.Vector3(0, 0.5, this.baseZPosition - 0.5),
                new THREE.Vector3(this.cardSpacing * 0.7, 0.3, this.baseZPosition - 0.5)
            ];
            
            const showcaseScales = [1.1, 1.15, 1.1];
            const duration = 1000;
            const startTime = Date.now();
            
            const startPositions = this.cardMeshes.map(mesh => mesh ? mesh.position.clone() : null);
            const startScales = this.cardMeshes.map(mesh => mesh ? mesh.scale.clone() : null);
            
            const animate = () => {
                const elapsed = Date.now() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3);
                
                this.cardMeshes.forEach((mesh, index) => {
                    if (mesh && startPositions[index] && startScales[index]) {
                        mesh.position.lerpVectors(startPositions[index], showcasePositions[index], eased);
                        
                        const targetScale = showcaseScales[index];
                        const currentScale = startScales[index].x + (targetScale - startScales[index].x) * eased;
                        mesh.scale.setScalar(currentScale);
                    }
                });
                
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
     * 整组三张统一收场动画
     * 三张牌同时向中心收缩并淡出，营造优雅的收场效果
     * @returns {Promise<void>}
     */
    animateSpreadFinale() {
        return new Promise((resolve) => {
            const finalePosition = new THREE.Vector3(0, 0, this.baseZPosition + 2);
            const duration = 1200;
            const startTime = Date.now();
            
            const startPositions = this.cardMeshes.map(mesh => mesh ? mesh.position.clone() : null);
            const startRotations = this.cardMeshes.map(mesh => mesh ? mesh.rotation.clone() : null);
            const startScales = this.cardMeshes.map(mesh => mesh ? mesh.scale.clone() : null);
            
            const animate = () => {
                const elapsed = Date.now() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 4);
                
                this.cardMeshes.forEach((mesh, index) => {
                    if (mesh && startPositions[index] && startRotations[index] && startScales[index]) {
                        mesh.position.lerpVectors(startPositions[index], finalePosition, eased);
                        
                        mesh.rotation.x = startRotations[index].x + (Math.PI * 2 * index * 0.1) * eased;
                        mesh.rotation.z = startRotations[index].z + (Math.PI * 0.2 * (index - 1)) * eased;
                        
                        const targetScale = 0.3;
                        const currentScale = startScales[index].x + (targetScale - startScales[index].x) * eased;
                        mesh.scale.setScalar(currentScale);
                        
                        if (mesh.material) {
                            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                            materials.forEach(mat => {
                                if (mat.opacity !== undefined) {
                                    mat.opacity = 1 - eased;
                                    mat.transparent = true;
                                }
                            });
                        }
                    }
                });
                
                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    this.cardMeshes.forEach(mesh => {
                        if (mesh) {
                            mesh.visible = false;
                        }
                    });
                    resolve();
                }
            };
            
            animate();
        });
    }
    
    /**
     * 销毁所有卡牌并清理资源
     * @returns {void}
     */
    dispose() {
        this.reset();
    }
}
